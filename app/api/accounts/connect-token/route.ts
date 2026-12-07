import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import SocialAccount from "@/models/SocialAccount";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";

interface MetaPageItem {
  id: string;
  name: string;
  access_token?: string;
  picture?: { data?: { url?: string } };
  instagram_business_account?: {
    id: string;
    username?: string;
    profile_picture_url?: string;
  };
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    let token =
      typeof body?.accessToken === "string" ? body.accessToken.trim() : "";

    if (!token) {
      return NextResponse.json(
        { error: "Access token is required." },
        { status: 400 }
      );
    }

    // If META_APP_ID & META_APP_SECRET are set, try exchanging for a 60-day token
    const appId = process.env.META_APP_ID;
    const appSecret = process.env.META_APP_SECRET;
    let expiresInSeconds = 60 * 24 * 60 * 60;

    if (
      appId &&
      appSecret &&
      appId !== "your_meta_app_id" &&
      appSecret !== "your_meta_app_secret"
    ) {
      try {
        const longUrl = new URL(`${GRAPH_BASE}/oauth/access_token`);
        longUrl.searchParams.set("grant_type", "fb_exchange_token");
        longUrl.searchParams.set("client_id", appId);
        longUrl.searchParams.set("client_secret", appSecret);
        longUrl.searchParams.set("fb_exchange_token", token);
        const longRes = await fetch(longUrl.toString());
        const longData = await longRes.json();
        if (longRes.ok && longData?.access_token) {
          token = longData.access_token;
          if (typeof longData.expires_in === "number") {
            expiresInSeconds = longData.expires_in;
          }
        }
      } catch {
        // Keep original token if exchange isn't applicable (e.g. Page token)
      }
    }

    const tokenExpiresAt = new Date(Date.now() + expiresInSeconds * 1000);

    // 1. Try /me/accounts (works for User Access Tokens)
    const accountsUrl = new URL(`${GRAPH_BASE}/me/accounts`);
    accountsUrl.searchParams.set(
      "fields",
      "id,name,access_token,picture,instagram_business_account{id,username,profile_picture_url}"
    );
    accountsUrl.searchParams.set("access_token", token);

    const accountsRes = await fetch(accountsUrl.toString());
    const accountsData = await accountsRes.json();

    let pages: MetaPageItem[] = [];
    if (accountsRes.ok && Array.isArray(accountsData?.data)) {
      pages = accountsData.data;
    }

    // 2. Fallback: if token is already a Page Access Token, query /me directly
    if (pages.length === 0) {
      const meUrl = new URL(`${GRAPH_BASE}/me`);
      meUrl.searchParams.set(
        "fields",
        "id,name,picture,instagram_business_account{id,username,profile_picture_url}"
      );
      meUrl.searchParams.set("access_token", token);

      const meRes = await fetch(meUrl.toString());
      const meData = await meRes.json();

      if (!meRes.ok || !meData?.id) {
        return NextResponse.json(
          {
            error:
              meData?.error?.message ||
              accountsData?.error?.message ||
              "Invalid Meta access token or no Facebook Pages found.",
          },
          { status: 400 }
        );
      }

      // Only treat /me as a Page if /me/accounts failed (Page token) or had no pages
      if (!accountsRes.ok) {
        pages = [{ ...meData, access_token: token }];
      }
    }

    if (pages.length === 0) {
      return NextResponse.json(
        {
          error:
            "No Facebook Pages returned for this token. Make sure pages_show_list and pages_manage_posts are selected in Graph API Explorer.",
        },
        { status: 400 }
      );
    }

    await connectDB();
    const saved = [];

    for (const page of pages) {
      const pageToken = page.access_token || token;

      const fbDoc = await SocialAccount.findOneAndUpdate(
        {
          userId: user.userId,
          platform: "facebook",
          platformAccountId: page.id,
        },
        {
          userId: user.userId,
          platform: "facebook",
          accountName: page.name,
          accountHandle: page.name,
          platformAccountId: page.id,
          accessToken: pageToken,
          tokenExpiresAt,
          avatarUrl: page.picture?.data?.url || "",
          isConnected: true,
        },
        { upsert: true, new: true }
      ).select("-accessToken");
      saved.push(fbDoc);

      if (page.instagram_business_account?.id) {
        const ig = page.instagram_business_account;
        const igDoc = await SocialAccount.findOneAndUpdate(
          {
            userId: user.userId,
            platform: "instagram",
            platformAccountId: ig.id,
          },
          {
            userId: user.userId,
            platform: "instagram",
            accountName: ig.username ? `@${ig.username}` : page.name,
            accountHandle: ig.username || "",
            platformAccountId: ig.id,
            accessToken: pageToken,
            tokenExpiresAt,
            avatarUrl:
              ig.profile_picture_url || page.picture?.data?.url || "",
            isConnected: true,
          },
          { upsert: true, new: true }
        ).select("-accessToken");
        saved.push(igDoc);
      }
    }

    return NextResponse.json({
      success: true,
      connectedCount: saved.length,
      accounts: saved,
    });
  } catch (error) {
    console.error("Connect token error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to connect Meta token.",
      },
      { status: 500 }
    );
  }
}
