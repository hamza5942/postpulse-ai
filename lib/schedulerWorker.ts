import { connectDB } from "@/lib/db";
import { publishScheduledPost } from "@/lib/publishers";
import ScheduledPost, {
  type IScheduledPost,
} from "@/models/ScheduledPost";

const BATCH_SIZE = 25;
const STALE_PUBLISHING_MS = 3 * 60 * 1000;

export interface ScheduledPublishSummary {
  id: string;
  status: "published" | "failed";
  publishResults: Record<
    string,
    { success: boolean; postId?: string; postUrl?: string; error?: string }
  >;
}

export async function publishDueScheduledPosts(): Promise<
  ScheduledPublishSummary[]
> {
  await connectDB();

  const now = new Date();
  const staleBefore = new Date(now.getTime() - STALE_PUBLISHING_MS);
  const [duePosts, stalePosts] = await Promise.all([
    ScheduledPost.find({
      status: "scheduled",
      scheduledAt: { $lte: now },
    }).limit(BATCH_SIZE),
    ScheduledPost.find({
      status: "publishing",
      $or: [
        { publishingStartedAt: { $lte: staleBefore } },
        {
          publishingStartedAt: { $exists: false },
          createdAt: { $lte: staleBefore },
        },
      ],
    }).limit(BATCH_SIZE),
  ]);

  const summary: ScheduledPublishSummary[] = [];

  for (const candidate of duePosts) {
    const claimedAt = new Date();
    const claimedPost = await ScheduledPost.findOneAndUpdate(
      {
        _id: candidate._id,
        status: "scheduled",
        scheduledAt: { $lte: claimedAt },
      },
      {
        $set: {
          status: "publishing",
          publishingStartedAt: claimedAt,
        },
      },
      { returnDocument: "after" }
    );

    if (claimedPost) {
      summary.push(await publishClaimedPost(claimedPost));
    }
  }

  for (const candidate of stalePosts) {
    const claimedAt = new Date();
    const claimedPost = await ScheduledPost.findOneAndUpdate(
      {
        _id: candidate._id,
        status: "publishing",
        $or: [
          { publishingStartedAt: { $lte: staleBefore } },
          {
            publishingStartedAt: { $exists: false },
            createdAt: { $lte: staleBefore },
          },
        ],
      },
      {
        $set: { publishingStartedAt: claimedAt },
      },
      { returnDocument: "after" }
    );

    if (claimedPost) {
      summary.push(await publishClaimedPost(claimedPost));
    }
  }

  return summary;
}

async function publishClaimedPost(
  post: IScheduledPost
): Promise<ScheduledPublishSummary> {
  let status: "published" | "failed";
  let publishResults: ScheduledPublishSummary["publishResults"];

  try {
    ({ status, publishResults } = await publishScheduledPost(post));
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Publishing failed unexpectedly.";
    status = "failed";
    publishResults = Object.fromEntries(
      post.platforms.map((platform) => [
        platform,
        { success: false, error: message },
      ])
    );
  }

  post.status = status;
  post.publishResults = publishResults;
  if (status === "published") {
    post.publishedAt = new Date();
  }
  await post.save();

  return {
    id: post._id.toString(),
    status,
    publishResults,
  };
}
