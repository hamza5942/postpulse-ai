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
    const format: PostFormat = ["IMAGE", "REEL", "TEXT"].includes(body?.format)
      ? body.format
      : "IMAGE";
    const platforms: SocialPlatform[] =
      Array.isArray(body?.platforms) && body.platforms.length > 0
        ? body.platforms.filter((p: string) =>
            ["instagram", "facebook", "linkedin"].includes(p)
          )
        : ["instagram", "facebook", "linkedin"];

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
      count: 1,
      format,
      platforms,
    });

    const first = items[0];
    if (!first) {
      throw new Error("AI did not return a post.");
    }

    let mediaUrl = "";
    let mediaType: "image" | "video" | "none" = "none";
    if (format === "IMAGE") {
      if (!first.imagePrompt.trim()) {
        throw new Error("AI did not provide an image prompt for this post.");
      }
      const uploaded = await generateAndUploadImage(
        first.imagePrompt,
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
      topic,
      format,
      platforms,
      captions: {
        instagram: first.captions?.instagram || topic,
        facebook: first.captions?.facebook || topic,
        linkedin: first.captions?.linkedin || topic,
      },
      reelScript:
        format === "REEL" && first.reelScript
          ? {
              hook: first.reelScript.hook || "",
              body: first.reelScript.body || "",
              cta: first.reelScript.cta || "",
            }
          : undefined,
      imagePrompt: first.imagePrompt || "",
      mediaUrl,
      mediaType,
      scheduledAt: new Date(),
      status: "draft",
    });

    return NextResponse.json({
      success: true,
      post,
      whatThisPostIsAbout: first.summary || topic,
    });
  } catch (error) {
    console.error("Generate preview error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate post preview.",
      },
      { status: 500 }
    );
  }
}
