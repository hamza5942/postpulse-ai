import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { publishScheduledPost } from "@/lib/publishers";
import ScheduledPost from "@/models/ScheduledPost";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  await connectDB();

  const existing = await ScheduledPost.findOne({ _id: id, userId: user.userId });
  if (!existing) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  if (existing.status === "published") {
    return NextResponse.json({
      success: true,
      alreadyPublished: true,
      message: "Already published successfully",
      post: existing,
    });
  }

  const post = await ScheduledPost.findOneAndUpdate(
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

  if (!post) {
    return NextResponse.json(
      { error: "Post is already publishing or published." },
      { status: 409 }
    );
  }

  const { status, publishResults } = await publishScheduledPost(post);

  post.status = status;
  post.publishResults = publishResults;
  if (status === "published") {
    post.publishedAt = new Date();
  }
  await post.save();

  return NextResponse.json({
    success: status === "published",
    post,
  });
}
