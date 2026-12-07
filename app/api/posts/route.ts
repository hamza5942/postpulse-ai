import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import ScheduledPost from "@/models/ScheduledPost";

export async function GET(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const status = req.nextUrl.searchParams.get("status");
  const filter: Record<string, unknown> = { userId: user.userId };
  if (status && status !== "all") {
    filter.status = status;
  }

  const posts = await ScheduledPost.find(filter)
    .sort({ scheduledAt: 1, createdAt: -1 })
    .lean();

  return NextResponse.json({ posts });
}
