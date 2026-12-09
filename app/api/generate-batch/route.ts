import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { generateAIPosts, generateAndUploadImage } from "@/lib/ai";
import { getAuthUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import ScheduledPost, { type PostFormat } from "@/models/ScheduledPost";
import type { SocialPlatform } from "@/models/SocialAccount";

export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const topic = String(body?.topic || "").trim();
    const brandTone = String(body?.brandTone || "Authority & B2B");
    const count = Math.min(Math.max(Number(body?.count) || 3, 1), 14);
    const format: PostFormat = ["IMAGE", "REEL", "TEXT"].includes(body?.format)
      ? body.format
      : "IMAGE";
    const platforms: SocialPlatform[] =
      Array.isArray(body?.platforms) && body.platforms.length > 0
        ? body.platforms.filter((p: string) =>
            ["instagram", "facebook", "linkedin"].includes(p)
          )
        : ["instagram", "facebook", "linkedin"];

    const startDate = body?.startDateTime
      ? new Date(body.startDateTime)
      : new Date(Date.now() + 30 * 60 * 1000);
    const intervalHours = Math.max(Number(body?.intervalHours) || 24, 1);

    if (!topic) {
      return NextResponse.json(
        { error: "Topic / Offer Brief is required." },
        { status: 400 }
      );
    }

    if (
      Number.isNaN(startDate.getTime()) ||
      startDate.getTime() <= Date.now()
    ) {
      return NextResponse.json(
        { error: "Please select a valid future date & time to schedule." },
        { status: 400 }
      );
    }

    const { items, brandKit } = await generateAIPosts({
      userId: user.userId,
      topic,
      brandTone,
      count,
      format,
      platforms,
    });

    const batchId = crypto.randomUUID();
    await connectDB();

    const createdPosts = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const scheduledAt = new Date(
        startDate.getTime() + i * intervalHours * 60 * 60 * 1000
      );

      let mediaUrl = "";
      let mediaType: "image" | "video" | "none" = "none";

      if (format === "IMAGE") {
        if (!item?.imagePrompt?.trim()) {
          throw new Error("AI did not provide an image prompt for this post.");
        }
        const uploaded = await generateAndUploadImage(
          item.imagePrompt,
          user.userId,
          brandKit
        );
        mediaUrl = uploaded.mediaUrl;
        mediaType = uploaded.mediaType;
      }

      const doc = await ScheduledPost.create({
        userId: user.userId,
        batchId,
        topic,
        format,
        platforms,
        captions: {
          instagram: item.captions?.instagram || "",
          facebook: item.captions?.facebook || "",
          linkedin: item.captions?.linkedin || "",
        },
        reelScript:
          format === "REEL" && item.reelScript
            ? {
                hook: item.reelScript.hook || "",
                body: item.reelScript.body || "",
                cta: item.reelScript.cta || "",
              }
            : undefined,
        imagePrompt: item.imagePrompt || "",
        mediaUrl,
        mediaType,
        scheduledAt,
        status: "scheduled",
      });

      createdPosts.push(doc);
    }

    return NextResponse.json({
      success: true,
      batchId,
      posts: createdPosts,
    });
  } catch (error) {
    console.error("Generate batch error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate AI batch.",
      },
      { status: 500 }
    );
  }
}
