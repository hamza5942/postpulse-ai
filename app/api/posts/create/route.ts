import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { generateAIPosts, generateAndUploadImage } from "@/lib/ai";
import { getAuthUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import type { BrandKitFields } from "@/models/BrandKit";
import { publishScheduledPost } from "@/lib/publishers";
import ScheduledPost, {
  type MediaType,
  type PostFormat,
} from "@/models/ScheduledPost";
import type { SocialPlatform } from "@/models/SocialAccount";

export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const mode: "now" | "schedule" =
      body?.mode === "now" ? "now" : "schedule";
    const topic = String(body?.topic || "").trim();
    const brandTone = String(body?.brandTone || "Authority & B2B");
    const format: PostFormat = ["IMAGE", "REEL", "TEXT"].includes(body?.format)
      ? body.format
      : "IMAGE";
    const platforms: SocialPlatform[] =
      Array.isArray(body?.platforms) && body.platforms.length > 0
        ? body.platforms.filter((p: string) =>
            ["instagram", "facebook", "linkedin"].includes(p)
          )
        : ["instagram", "facebook", "linkedin"];
    const generateWithAI = Boolean(body?.generateWithAI);

    let captions = {
      instagram: String(body?.captions?.instagram || "").trim(),
      facebook: String(body?.captions?.facebook || "").trim(),
      linkedin: String(body?.captions?.linkedin || "").trim(),
    };
    let imagePrompt = String(body?.imagePrompt || topic).trim();
    let reelScript = body?.reelScript;
    let mediaUrl = String(body?.mediaUrl || "").trim();
    let mediaType: MediaType = ["image", "video", "none"].includes(
      body?.mediaType
    )
      ? body.mediaType
      : mediaUrl
        ? "image"
        : "none";

    if (!topic && !captions.instagram && !captions.facebook && !captions.linkedin) {
      return NextResponse.json(
        { error: "Please provide a topic or post caption." },
        { status: 400 }
      );
    }

    // Validate scheduledAt when mode === 'schedule'
    let scheduledAt = new Date();
    if (mode === "schedule") {
      if (!body?.scheduledAt) {
        return NextResponse.json(
          { error: "Please select a valid date & time to schedule." },
          { status: 400 }
        );
      }
      scheduledAt = new Date(body.scheduledAt);
      if (Number.isNaN(scheduledAt.getTime())) {
        return NextResponse.json(
          { error: "Invalid scheduledAt timestamp." },
          { status: 400 }
        );
      }
      if (scheduledAt.getTime() <= Date.now()) {
        return NextResponse.json(
          { error: "Scheduled date & time must be in the future." },
          { status: 400 }
        );
      }
    }

    // Generate AI captions / image if requested and not already filled
    const hasPreFilledCaptions = Boolean(
      captions.instagram || captions.facebook || captions.linkedin
    );
    let aiClient = null;
    let brandKit: BrandKitFields | undefined;

    if (generateWithAI && !hasPreFilledCaptions) {
      const generated = await generateAIPosts({
        userId: user.userId,
        topic: topic || "Social media update",
        brandTone,
        count: 1,
        format,
        platforms,
      });
      aiClient = generated.ai;
      brandKit = generated.brandKit;
      const first = generated.items[0];
      if (first) {
        captions = {
          instagram: first.captions?.instagram || topic,
          facebook: first.captions?.facebook || topic,
          linkedin: first.captions?.linkedin || topic,
        };
        imagePrompt = first.imagePrompt || imagePrompt;
        if (format === "REEL" && first.reelScript) {
          reelScript = first.reelScript;
        }
      }
    } else if (!hasPreFilledCaptions) {
      captions = {
        instagram: topic,
        facebook: topic,
        linkedin: topic,
      };
    } else {
      const fallbackText =
        captions.facebook || captions.instagram || captions.linkedin || topic;
      captions = {
        instagram: captions.instagram || fallbackText,
        facebook: captions.facebook || fallbackText,
        linkedin: captions.linkedin || fallbackText,
      };
    }

    if (generateWithAI && format === "IMAGE" && !mediaUrl && imagePrompt) {
      const uploaded = await generateAndUploadImage(
        aiClient,
        imagePrompt,
        user.userId,
        brandKit
      );
      mediaUrl = uploaded.mediaUrl;
      mediaType = uploaded.mediaType;
    }

    await connectDB();
    const post = await ScheduledPost.create({
      userId: user.userId,
      batchId: crypto.randomUUID(),
      topic: topic || captions.facebook.slice(0, 80),
      format,
      platforms,
      captions,
      reelScript,
      imagePrompt,
      mediaUrl,
      mediaType,
      scheduledAt,
      publishingStartedAt: mode === "now" ? new Date() : undefined,
      status: mode === "now" ? "publishing" : "scheduled",
    });

    if (mode === "schedule") {
      return NextResponse.json({
        success: true,
        post,
        message: "Post scheduled successfully",
      });
    }

    // mode === 'now': immediately publish across selected platforms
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
      publishResults,
      message:
        status === "published"
          ? "Post published immediately!"
          : "Publishing completed with errors. Check platform results.",
    });
  } catch (error) {
    console.error("Create post error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to create post.",
      },
      { status: 500 }
    );
  }
}
