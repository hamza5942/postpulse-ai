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
    const count = Math.min(Math.max(Number(body?.count) || 1, 1), 10);
    const format: PostFormat = ["IMAGE", "REEL", "TEXT"].includes(body?.format)
      ? body.format
      : "IMAGE";
    const platforms: SocialPlatform[] =
      Array.isArray(body?.platforms) && body.platforms.length > 0
        ? body.platforms.filter((p: string) =>
            ["instagram", "facebook", "linkedin"].includes(p)
          )
        : ["instagram", "facebook", "linkedin"];
    const mode: "now" | "schedule" =
      body?.mode === "schedule" ? "schedule" : "now";
    const intervalHours = Math.max(Number(body?.intervalHours) || 24, 1);

    if (mode === "schedule" && !body?.scheduledAt) {
      return NextResponse.json(
        { error: "Please select a valid date & time to schedule." },
        { status: 400 }
      );
    }

    const baseTime =
      mode === "schedule" ? new Date(body.scheduledAt) : new Date();
    const startMs = baseTime.getTime();

    if (mode === "schedule" && Number.isNaN(startMs)) {
      return NextResponse.json(
        { error: "Invalid scheduledAt timestamp." },
        { status: 400 }
      );
    }

    if (mode === "schedule" && startMs <= Date.now()) {
      return NextResponse.json(
        { error: "Scheduled date & time must be in the future." },
        { status: 400 }
      );
    }

    if (!topic) {
      return NextResponse.json(
        { error: "Topic / Offer Brief is required." },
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
    for (let i = 0; i < count; i++) {
      const item = items[i] || items[items.length - 1];
      const scheduledAt = new Date(startMs + i * intervalHours * 3600_000);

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
        topic: item?.summary || topic,
        format,
        platforms,
        captions: {
          instagram: item?.captions?.instagram || topic,
          facebook: item?.captions?.facebook || topic,
          linkedin: item?.captions?.linkedin || topic,
        },
        reelScript:
          format === "REEL" && item?.reelScript
            ? {
                hook: item.reelScript.hook || "",
                body: item.reelScript.body || "",
                cta: item.reelScript.cta || "",
              }
            : undefined,
        imagePrompt: item?.imagePrompt || "",
        mediaUrl,
        mediaType,
        scheduledAt,
        status: "draft",
      });

      createdPosts.push(doc);
    }

    return NextResponse.json({
      success: true,
      batchId,
      posts: createdPosts,
    });
  } catch (error) {
    console.error("Generate batch preview error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate batch preview.",
      },
      { status: 500 }
    );
  }
}
