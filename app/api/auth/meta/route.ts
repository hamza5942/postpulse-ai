import { SignJWT } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, verifyAuthToken } from "@/lib/auth";

function getStateSecret() {
  return new TextEncoder().encode(
    process.env.JWT_SECRET || "postpulse_super_secret_jwt_key_change_in_prod"
  );
}

export async function GET(req: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const clientId = process.env.META_APP_ID;
  const embed = req.nextUrl.searchParams.get("embed") === "true";

  if (!clientId || clientId === "your_meta_app_id") {
    return NextResponse.redirect(
      new URL(
        `/?oauth_error=${encodeURIComponent("META_APP_ID is not configured")}${embed ? "&embed=true" : ""}`,
        appUrl
      )
    );
  }

  let user = await getAuthUser(req);
  if (!user) {
    const queryToken = req.nextUrl.searchParams.get("token");
    if (queryToken) {
      user = await verifyAuthToken(queryToken);
    }
  }

  if (!user) {
    return NextResponse.redirect(
      new URL(`/login${embed ? "?embed=true" : ""}`, appUrl)
    );
  }

  const state = await new SignJWT({ userId: user.userId, embed })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("15m")
    .sign(getStateSecret());

  const redirectUri = `${appUrl}/api/auth/meta/callback`;
  const scopes = [
    "pages_show_list",
    "pages_read_engagement",
    "pages_manage_posts",
    "instagram_basic",
    "instagram_content_publish",
  ].join(",");

  const oauthUrl = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  oauthUrl.searchParams.set("client_id", clientId);
  oauthUrl.searchParams.set("redirect_uri", redirectUri);
  oauthUrl.searchParams.set("scope", scopes);
  oauthUrl.searchParams.set("response_type", "code");
  oauthUrl.searchParams.set("state", state);

  return NextResponse.redirect(oauthUrl.toString());
}
