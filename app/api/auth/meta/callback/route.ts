import { jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import SocialAccount from "@/models/SocialAccount";

function getStateSecret() {
  return new TextEncoder().encode(
    process.env.JWT_SECRET || "postpulse_super_secret_jwt_key_change_in_prod"
  );
}

interface MetaPageItem {
  id: string;
  name: string;
  access_token: string;
  picture?: { data?: { url?: string } };
  instagram_business_account?: {
    id: string;
    username?: string;
    profile_picture_url?: string;
  };
}

export async function GET(req: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const code = req.nextUrl.searchParams.get("code");
  const stateToken = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error_description");

  if (oauthError) {
    return NextResponse.redirect(
      new URL(`/?oauth_error=${encodeURIComponent(oauthError)}`, appUrl)
    );
  }

  if (!code || !stateToken) {
    return NextResponse.redirect(
      new URL("/?oauth_error=Missing+Meta+OAuth+code+or+state", appUrl)
    );
  }

  try {
    const { payload } = await jwtVerify(stateToken, getStateSecret());
    const userId = payload.userId as string;
    const embed = Boolean(payload.embed);

    const clientId = process.env.META_APP_ID!;
    const clientSecret = process.env.META_APP_SECRET!;
    const redirectUri = `${appUrl}/api/auth/meta/callback`;

    // 1. Exchange code for short-lived token
    const tokenUrl = new URL(
      "https://graph.facebook.com/v21.0/oauth/access_token"
    );
    tokenUrl.searchParams.set("client_id", clientId);
    tokenUrl.searchParams.set("client_secret", clientSecret);
    tokenUrl.searchParams.set("redirect_uri", redirectUri);
    tokenUrl.searchParams.set("code", code);

    const shortRes = await fetch(tokenUrl.toString());
    const shortData = await shortRes.json();
    if (!shortRes.ok || !shortData.access_token) {
      throw new Error(
        shortData?.error?.message || "Failed to obtain Meta short-lived token"
      );
    }

    // 2. Exchange for 60-day long-lived user token
    const longUrl = new URL(
      "https://graph.facebook.com/v21.0/oauth/access_token"
    );
    longUrl.searchParams.set("grant_type", "fb_exchange_token");
    longUrl.searchParams.set("client_id", clientId);
    longUrl.searchParams.set("client_secret", clientSecret);
    longUrl.searchParams.set("fb_exchange_token", shortData.access_token);

    const longRes = await fetch(longUrl.toString());
    const longData = await longRes.json();
    const userToken: string =
      longData?.access_token || shortData.access_token;
    const expiresInSeconds: number =
      typeof longData?.expires_in === "number"
        ? longData.expires_in
        : 60 * 24 * 60 * 60;
    const tokenExpiresAt = new Date(Date.now() + expiresInSeconds * 1000);

    // 3. Fetch Pages + linked Instagram Business accounts
    const pagesUrl = new URL("https://graph.facebook.com/v21.0/me/accounts");
    pagesUrl.searchParams.set(
      "fields",
      "id,name,access_token,picture,instagram_business_account{id,username,profile_picture_url}"
    );
    pagesUrl.searchParams.set("access_token", userToken);

    const pagesRes = await fetch(pagesUrl.toString());
    const pagesData = await pagesRes.json();
    if (!pagesRes.ok) {
      throw new Error(
        pagesData?.error?.message || "Failed to fetch Meta Pages"
      );
    }

    await connectDB();
    const pages: MetaPageItem[] = Array.isArray(pagesData?.data)
      ? pagesData.data
      : [];

    for (const page of pages) {
      const pageToken = page.access_token || userToken;

      await SocialAccount.findOneAndUpdate(
        {
          userId,
          platform: "facebook",
          platformAccountId: page.id,
        },
        {
          userId,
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
      );

      if (page.instagram_business_account?.id) {
        const ig = page.instagram_business_account;
        await SocialAccount.findOneAndUpdate(
          {
            userId,
            platform: "instagram",
            platformAccountId: ig.id,
          },
          {
            userId,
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
        );
      }
    }

    return NextResponse.redirect(
      new URL(
        `/?connected=meta${embed ? "&embed=true" : ""}`,
        appUrl
      )
    );
  } catch (error) {
    console.error("Meta OAuth callback error:", error);
    const msg =
      error instanceof Error ? error.message : "Meta OAuth callback failed";
    return NextResponse.redirect(
      new URL(`/?oauth_error=${encodeURIComponent(msg)}`, appUrl)
    );
  }
}
