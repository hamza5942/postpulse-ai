import SocialAccount, { type SocialPlatform } from "@/models/SocialAccount";
import type { IScheduledPost, PublishResultEntry } from "@/models/ScheduledPost";
import { publishToFacebook } from "./facebook";
import { publishToInstagram } from "./instagram";
import { publishToLinkedIn } from "./linkedin";

export async function publishScheduledPost(post: IScheduledPost): Promise<{
  status: "published" | "failed";
  publishResults: Record<string, PublishResultEntry>;
}> {
  const accounts = await SocialAccount.find({
    userId: post.userId,
    isConnected: true,
    platform: { $in: post.platforms },
  });

  const accountByPlatform = new Map<SocialPlatform, (typeof accounts)[number]>();
  for (const acc of accounts) {
    if (!accountByPlatform.has(acc.platform)) {
      accountByPlatform.set(acc.platform, acc);
    }
  }

  const publishResults: Record<string, PublishResultEntry> = {};

  const tasks = post.platforms.map(async (platform) => {
    const account = accountByPlatform.get(platform);
    if (!account) {
      return {
        platform,
        result: {
          success: false,
          error: `No connected ${platform} account found.`,
        } satisfies PublishResultEntry,
      };
    }

    if (platform === "instagram") {
      return {
        platform,
        result: await publishToInstagram(account, post),
      };
    }
    if (platform === "facebook") {
      return {
        platform,
        result: await publishToFacebook(account, post),
      };
    }
    return {
      platform,
      result: await publishToLinkedIn(account, post),
    };
  });

  const settled = await Promise.allSettled(tasks);
  let anySuccess = false;
  let anyFailure = false;

  for (let index = 0; index < settled.length; index++) {
    const item = settled[index];
    if (item.status === "fulfilled") {
      const { platform, result } = item.value;
      publishResults[platform] = result;
      if (result.success) anySuccess = true;
      else anyFailure = true;
    } else {
      anyFailure = true;
      publishResults[post.platforms[index]] = {
        success: false,
        error:
          item.reason instanceof Error
            ? item.reason.message
            : "Publishing failed unexpectedly.",
      };
    }
  }

  const status = anySuccess && !anyFailure ? "published" : "failed";
  return { status, publishResults };
}
