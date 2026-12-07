import type { ISocialAccount } from "@/models/SocialAccount";
import type { IScheduledPost, PublishResultEntry } from "@/models/ScheduledPost";

const LINKEDIN_API = "https://api.linkedin.com/rest";
const LINKEDIN_VERSION = "202610";

function linkedInHeaders(accessToken: string): Record<string, string> {
  return {
    Authorization: `Bearer ${accessToken}`,
    "Linkedin-Version": LINKEDIN_VERSION,
    "X-Restli-Protocol-Version": "2.0.0",
    "Content-Type": "application/json",
  };
}

async function uploadMediaToLinkedIn(
  ownerUrn: string,
  accessToken: string,
  mediaUrl: string,
  isVideo: boolean
): Promise<string> {
  const mediaRes = await fetch(mediaUrl);
  if (!mediaRes.ok) {
    throw new Error("Failed to download media from Cloudinary for LinkedIn.");
  }
  const arrayBuf = await mediaRes.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);

  const initEndpoint = isVideo
    ? `${LINKEDIN_API}/videos?action=initializeUpload`
    : `${LINKEDIN_API}/images?action=initializeUpload`;

  const initBody = isVideo
    ? {
        initializeUploadRequest: {
          owner: ownerUrn,
          fileSizeBytes: buffer.length,
          uploadCaptions: false,
          uploadThumbnail: false,
        },
      }
    : {
        initializeUploadRequest: {
          owner: ownerUrn,
        },
      };

  const initRes = await fetch(initEndpoint, {
    method: "POST",
    headers: linkedInHeaders(accessToken),
    body: JSON.stringify(initBody),
  });
  const initData = await initRes.json();

  if (!initRes.ok || !initData?.value?.uploadUrl) {
    throw new Error(
      initData?.message || "LinkedIn initializeUpload failed."
    );
  }

  const uploadUrl: string = isVideo
    ? initData.value.uploadInstructions?.[0]?.uploadUrl ||
      initData.value.uploadUrl
    : initData.value.uploadUrl;
  const assetUrn: string = isVideo
    ? initData.value.video
    : initData.value.image;

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": isVideo ? "video/mp4" : "application/octet-stream",
    },
    body: buffer,
  });

  if (!putRes.ok) {
    throw new Error(`LinkedIn binary upload failed (${putRes.status}).`);
  }

  return assetUrn;
}

export async function publishToLinkedIn(
  account: ISocialAccount,
  post: IScheduledPost
): Promise<PublishResultEntry> {
  const authorUrn = account.platformAccountId;
  const accessToken = account.accessToken;
  const commentary =
    post.captions?.linkedin || post.captions?.facebook || post.topic;

  try {
    let mediaUrn: string | undefined;
    if (post.mediaUrl && post.mediaType !== "none") {
      const isVideo = post.format === "REEL" || post.mediaType === "video";
      mediaUrn = await uploadMediaToLinkedIn(
        authorUrn,
        accessToken,
        post.mediaUrl,
        isVideo
      );
    }

    const postBody: Record<string, unknown> = {
      author: authorUrn,
      commentary,
      visibility: "PUBLIC",
      distribution: {
        feedDistribution: "MAIN_FEED",
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    };

    if (mediaUrn) {
      postBody.content = {
        media: {
          id: mediaUrn,
        },
      };
    }

    const res = await fetch(`${LINKEDIN_API}/posts`, {
      method: "POST",
      headers: linkedInHeaders(accessToken),
      body: JSON.stringify(postBody),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        success: false,
        error: `LinkedIn post failed (${res.status}): ${errText}`,
      };
    }

    const postId = res.headers.get("x-restli-id") || undefined;
    return {
      success: true,
      postId,
      postUrl: postId
        ? `https://www.linkedin.com/feed/update/${postId}`
        : "https://www.linkedin.com/feed/",
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "LinkedIn publish error.",
    };
  }
}
