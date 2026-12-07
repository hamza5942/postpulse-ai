import type { ISocialAccount } from "@/models/SocialAccount";
import type { IScheduledPost, PublishResultEntry } from "@/models/ScheduledPost";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function publishToInstagram(
  account: ISocialAccount,
  post: IScheduledPost
): Promise<PublishResultEntry> {
  const igUserId = account.platformAccountId;
  const accessToken = account.accessToken;
  const caption = post.captions?.instagram || post.captions?.facebook || post.topic;

  if (!post.mediaUrl) {
    return {
      success: false,
      error: "Instagram requires an image or Reel video URL.",
    };
  }

  try {
    const isReel = post.format === "REEL" || post.mediaType === "video";

    const containerBody: Record<string, unknown> = {
      caption,
      access_token: accessToken,
    };

    if (isReel) {
      containerBody.media_type = "REELS";
      containerBody.video_url = post.mediaUrl;
      containerBody.share_to_feed = true;
    } else {
      containerBody.image_url = post.mediaUrl;
    }

    const createRes = await fetch(`${GRAPH_BASE}/${igUserId}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(containerBody),
    });
    const createData = await createRes.json();

    if (!createRes.ok || !createData.id) {
      return {
        success: false,
        error:
          createData?.error?.message ||
          "Failed to create Instagram media container.",
      };
    }

    const creationId: string = createData.id;

    // For Reels, poll container status every 4s (up to 60s) until FINISHED
    if (isReel) {
      let finished = false;
      for (let attempt = 0; attempt < 15; attempt++) {
        await sleep(4000);
        const statusRes = await fetch(
          `${GRAPH_BASE}/${creationId}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`
        );
        const statusData = await statusRes.json();
        if (statusData?.status_code === "FINISHED") {
          finished = true;
          break;
        }
        if (statusData?.status_code === "ERROR") {
          return {
            success: false,
            error: "Instagram Reel processing failed on Meta servers.",
          };
        }
      }

      if (!finished) {
        return {
          success: false,
          error: "Timed out waiting for Instagram Reel container to finish.",
        };
      }
    }

    const publishRes = await fetch(`${GRAPH_BASE}/${igUserId}/media_publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creation_id: creationId,
        access_token: accessToken,
      }),
    });
    const publishData = await publishRes.json();

    if (!publishRes.ok || !publishData.id) {
      return {
        success: false,
        error:
          publishData?.error?.message || "Failed to publish Instagram media.",
      };
    }

    return {
      success: true,
      postId: publishData.id,
      postUrl: "https://www.instagram.com/",
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Instagram publish error.",
    };
  }
}
