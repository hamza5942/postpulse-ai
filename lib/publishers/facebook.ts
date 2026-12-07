import type { ISocialAccount } from "@/models/SocialAccount";
import type { IScheduledPost, PublishResultEntry } from "@/models/ScheduledPost";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";

export async function publishToFacebook(
  account: ISocialAccount,
  post: IScheduledPost
): Promise<PublishResultEntry> {
  const pageId = account.platformAccountId;
  const accessToken = account.accessToken;
  const message =
    post.captions?.facebook || post.captions?.instagram || post.topic;

  try {
    let endpoint = `${GRAPH_BASE}/${pageId}/feed`;
    let payload: Record<string, unknown> = {
      message,
      access_token: accessToken,
    };

    if (post.mediaUrl && (post.format === "REEL" || post.mediaType === "video")) {
      endpoint = `${GRAPH_BASE}/${pageId}/videos`;
      payload = {
        file_url: post.mediaUrl,
        description: message,
        access_token: accessToken,
      };
    } else if (post.mediaUrl && post.mediaType === "image") {
      endpoint = `${GRAPH_BASE}/${pageId}/photos`;
      payload = {
        url: post.mediaUrl,
        message,
        access_token: accessToken,
      };
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok || (!data.id && !data.post_id)) {
      return {
        success: false,
        error: data?.error?.message || "Failed to publish to Facebook Page.",
      };
    }

    const postId: string = data.post_id || data.id;
    return {
      success: true,
      postId,
      postUrl: `https://www.facebook.com/${postId}`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Facebook publish error.",
    };
  }
}
