import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import ScheduledPost from "@/models/ScheduledPost";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json();

  const updates: Record<string, unknown> = {};
  if (body.captions) updates.captions = body.captions;
  if (body.scheduledAt !== undefined) {
    const scheduledAt = new Date(body.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      return NextResponse.json(
        { error: "Invalid scheduledAt timestamp." },
        { status: 400 }
      );
    }
    updates.scheduledAt = scheduledAt;
  }
  if (Array.isArray(body.platforms)) updates.platforms = body.platforms;
  if (typeof body.mediaUrl === "string") updates.mediaUrl = body.mediaUrl;
  if (body.mediaType) updates.mediaType = body.mediaType;
  if (body.reelScript) updates.reelScript = body.reelScript;
  if (body.status) updates.status = body.status;

  await connectDB();
  const post = await ScheduledPost.findOneAndUpdate(
    { _id: id, userId: user.userId },
    { $set: updates },
    { new: true }
  );

  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, post });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  await connectDB();
  const deleted = await ScheduledPost.findOneAndDelete({
    _id: id,
    userId: user.userId,
  });

  if (!deleted) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
