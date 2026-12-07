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
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const embed = req.nextUrl.searchParams.get("embed") === "true";

  if (!clientId || clientId === "your_linkedin_client_id") {
    return NextResponse.redirect(
      new URL(
        `/?oauth_error=${encodeURIComponent("LINKEDIN_CLIENT_ID is not configured")}${embed ? "&embed=true" : ""}`,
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

  const redirectUri = `${appUrl}/api/auth/linkedin/callback`;
  const oauthUrl = new URL("https://www.linkedin.com/oauth/v2/authorization");
  oauthUrl.searchParams.set("response_type", "code");
  oauthUrl.searchParams.set("client_id", clientId);
  oauthUrl.searchParams.set("redirect_uri", redirectUri);
  oauthUrl.searchParams.set("scope", "openid profile email w_member_social");
  oauthUrl.searchParams.set("state", state);

  return NextResponse.redirect(oauthUrl.toString());
}
