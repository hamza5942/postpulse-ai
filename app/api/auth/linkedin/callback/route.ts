import { jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import SocialAccount from "@/models/SocialAccount";

function getStateSecret() {
  return new TextEncoder().encode(
    process.env.JWT_SECRET || "postpulse_super_secret_jwt_key_change_in_prod"
  );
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
      new URL("/?oauth_error=Missing+LinkedIn+OAuth+code+or+state", appUrl)
    );
  }

  try {
    const { payload } = await jwtVerify(stateToken, getStateSecret());
    const userId = payload.userId as string;
    const embed = Boolean(payload.embed);

    const clientId = process.env.LINKEDIN_CLIENT_ID!;
    const clientSecret = process.env.LINKEDIN_CLIENT_SECRET!;
    const redirectUri = `${appUrl}/api/auth/linkedin/callback`;

    const tokenRes = await fetch(
      "https://www.linkedin.com/oauth/v2/accessToken",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
          client_id: clientId,
          client_secret: clientSecret,
        }),
      }
    );

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(
        tokenData?.error_description ||
          "Failed to exchange LinkedIn authorization code"
      );
    }

    const accessToken: string = tokenData.access_token;
    const expiresIn: number =
      typeof tokenData.expires_in === "number"
        ? tokenData.expires_in
        : 60 * 24 * 60 * 60;
    const tokenExpiresAt = new Date(Date.now() + expiresIn * 1000);

    const profileRes = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const profile = await profileRes.json();
    if (!profileRes.ok || !profile.sub) {
      throw new Error("Failed to fetch LinkedIn userinfo profile");
    }

    const personUrn = `urn:li:person:${profile.sub}`;
    await connectDB();

    await SocialAccount.findOneAndUpdate(
      {
        userId,
        platform: "linkedin",
        platformAccountId: personUrn,
      },
      {
        userId,
        platform: "linkedin",
        accountName: profile.name || "LinkedIn Member",
        accountHandle: profile.email || "",
        platformAccountId: personUrn,
        accessToken,
        tokenExpiresAt,
        avatarUrl: profile.picture || "",
        isConnected: true,
      },
      { upsert: true, new: true }
    );

    return NextResponse.redirect(
      new URL(
        `/?connected=linkedin${embed ? "&embed=true" : ""}`,
        appUrl
      )
    );
  } catch (error) {
    console.error("LinkedIn OAuth callback error:", error);
    const msg =
      error instanceof Error
        ? error.message
        : "LinkedIn OAuth callback failed";
    return NextResponse.redirect(
      new URL(`/?oauth_error=${encodeURIComponent(msg)}`, appUrl)
    );
  }
}
