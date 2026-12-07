import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { publishScheduledPost } from "@/lib/publishers";
import ScheduledPost from "@/models/ScheduledPost";

export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const postIds: string[] = Array.isArray(body?.postIds)
      ? body.postIds.filter((id: unknown): id is string => typeof id === "string")
      : [];
    const mode: "now" | "schedule" =
      body?.mode === "schedule" ? "schedule" : "now";

    if (postIds.length === 0) {
      return NextResponse.json(
        { error: "postIds array is required." },
        { status: 400 }
      );
    }

    await connectDB();

    if (mode === "schedule") {
      await ScheduledPost.updateMany(
        { _id: { $in: postIds }, userId: user.userId },
        { $set: { status: "scheduled" } }
      );
      const updated = await ScheduledPost.find({
        _id: { $in: postIds },
        userId: user.userId,
      }).sort({ scheduledAt: 1 });

      return NextResponse.json({
        success: true,
        posts: updated,
        message: `Scheduled ${updated.length} post(s) successfully.`,
      });
    }

    // mode === 'now': iterate through postIds and publish each
    const results = [];
    let allSucceeded = true;

    for (const id of postIds) {
      const existing = await ScheduledPost.findOne({
        _id: id,
        userId: user.userId,
      });
      if (!existing) continue;

      if (existing.status === "published") {
        results.push(existing);
        continue;
      }

      const locked = await ScheduledPost.findOneAndUpdate(
        {
          _id: id,
          userId: user.userId,
          status: { $nin: ["publishing", "published"] },
        },
        {
          $set: {
            status: "publishing",
            publishingStartedAt: new Date(),
          },
        },
        { returnDocument: "after" }
      );
      if (!locked) continue;

      const { status, publishResults } = await publishScheduledPost(locked);
      locked.status = status;
      locked.publishResults = publishResults;
      if (status === "published") {
        locked.publishedAt = new Date();
      } else {
        allSucceeded = false;
      }
      await locked.save();
      results.push(locked);
    }

    return NextResponse.json({
      success: allSucceeded,
      posts: results,
    });
  } catch (error) {
    console.error("Publish batch error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Batch publish failed.",
      },
      { status: 500 }
    );
  }
}
