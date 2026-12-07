import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { connectDB } from "./db";
import User from "@/models/User";

export const SESSION_COOKIE_NAME = "postpulse_session";
export const TOKEN_STORAGE_KEY = "postpulse_token";

export interface AuthPayload {
  userId: string;
  email: string;
  name: string;
  role: string;
}

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET || "postpulse_super_secret_jwt_key_change_in_prod";
  return new TextEncoder().encode(secret);
}

export async function signAuthToken(payload: AuthPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifyAuthToken(
  token: string
): Promise<AuthPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.userId === "string" &&
      typeof payload.email === "string"
    ) {
      return {
        userId: payload.userId,
        email: payload.email,
        name: typeof payload.name === "string" ? payload.name : "Codex Admin",
        role: typeof payload.role === "string" ? payload.role : "admin",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getAuthUser(
  req?: NextRequest | Request
): Promise<AuthPayload | null> {
  // 1. Check Authorization: Bearer <token> header first (critical for cross-origin iframes)
  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const bearerToken = authHeader.slice(7).trim();
      if (bearerToken) {
        const verified = await verifyAuthToken(bearerToken);
        if (verified) return verified;
      }
    }

    if ("cookies" in req && typeof req.cookies?.get === "function") {
      const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
      if (cookieToken) {
        const verified = await verifyAuthToken(cookieToken);
        if (verified) return verified;
      }
    }
  }

  // 2. Fallback to Next.js cookies() store
  try {
    const cookieStore = await cookies();
    const cookieToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (cookieToken) {
      return await verifyAuthToken(cookieToken);
    }
  } catch {
    // Ignore if called outside request context
  }

  return null;
}

export function setAuthCookie(
  res: NextResponse,
  token: string,
  req?: Request
): void {
  const forwardedProto = req?.headers.get("x-forwarded-proto") || "";
  const isHttps =
    forwardedProto.includes("https") ||
    req?.url?.startsWith("https://") ||
    process.env.NODE_ENV === "production";

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "none",
    secure: Boolean(isHttps) || true,
    partitioned: true,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearAuthCookie(res: NextResponse, req?: Request): void {
  const forwardedProto = req?.headers.get("x-forwarded-proto") || "";
  const isHttps =
    forwardedProto.includes("https") ||
    req?.url?.startsWith("https://") ||
    process.env.NODE_ENV === "production";

  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "none",
    secure: Boolean(isHttps) || true,
    partitioned: true,
    path: "/",
    maxAge: 0,
  });
}

let seedPromise: Promise<void> | null = null;

export async function ensureAdminSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    try {
      await connectDB();
      const adminEmail = (
        process.env.ADMIN_EMAIL || "cds@gmail.com"
      ).toLowerCase();
      const adminPassword = process.env.ADMIN_PASSWORD || "cds@12345678";

      const existing = await User.findOne({ email: adminEmail }).lean();
      if (!existing) {
        const passwordHash = await bcrypt.hash(adminPassword, 12);
        await User.create({
          name: "Codex Admin",
          email: adminEmail,
          passwordHash,
          role: "admin",
        });
      }
    } finally {
      seedPromise = null;
    }
  })();

  return seedPromise;
}
