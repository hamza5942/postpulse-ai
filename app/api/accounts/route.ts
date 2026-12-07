import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import SocialAccount from "@/models/SocialAccount";

export async function GET(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const accounts = await SocialAccount.find({
    userId: user.userId,
    isConnected: true,
  })
    .select("-accessToken")
    .sort({ updatedAt: -1 })
    .lean();

  return NextResponse.json({ accounts });
}
