import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { uploadBufferToCloudinary } from "@/lib/cloudinary";
import { connectDB } from "@/lib/db";
import ScheduledPost from "@/models/ScheduledPost";

export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const postId = formData.get("postId");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No media file uploaded." },
        { status: 400 }
      );
    }

    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isVideo && !isImage) {
      return NextResponse.json(
        { error: "Only PNG/JPG/WebP images or MP4/MOV videos are supported." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploaded = await uploadBufferToCloudinary(buffer, {
      folder: `postpulse-ai/${user.userId}`,
      resourceType: isVideo ? "video" : "image",
    });

    const mediaType = isVideo ? "video" : "image";

    if (typeof postId === "string" && postId.trim()) {
      await connectDB();
      await ScheduledPost.findOneAndUpdate(
        { _id: postId, userId: user.userId },
        { mediaUrl: uploaded.secureUrl, mediaType }
      );
    }

    return NextResponse.json({
      success: true,
      mediaUrl: uploaded.secureUrl,
      mediaType,
    });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Media upload failed.",
      },
      { status: 500 }
    );
  }
}
