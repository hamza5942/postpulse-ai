import { NextRequest, NextResponse } from "next/server";
import BrandKit, {
  type BrandLogoPosition,
} from "@/models/BrandKit";
import { getAuthUser } from "@/lib/auth";
import { uploadBufferToCloudinary } from "@/lib/cloudinary";
import { connectDB } from "@/lib/db";

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const VALID_LOGO_POSITIONS: BrandLogoPosition[] = [
  "bottom-right",
  "bottom-left",
  "none",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const brandKit = await BrandKit.findOne({ userId: user.userId }).lean();
    return NextResponse.json({ success: true, brandKit });
  } catch (error) {
    console.error("Load Brand Kit failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load Brand Kit." },
      { status: 500 }
    );
  }
}

async function saveBrandKit(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const existing = await BrandKit.findOne({ userId: user.userId });
    const isMultipart = req.headers
      .get("content-type")
      ?.includes("multipart/form-data");
    const formData = isMultipart ? await req.formData() : null;
    let body: Record<string, unknown> = {};

    if (!formData) {
      const json: unknown = await req.json();
      if (!isRecord(json)) {
        return NextResponse.json(
          { error: "Brand Kit data must be an object." },
          { status: 400 }
        );
      }
      body = json;
    }

    const readString = (key: string, previous: string) => {
      const value = formData ? formData.get(key) : body[key];
      return typeof value === "string" ? value.trim() : previous;
    };

    const positionValue = readString(
      "logoPosition",
      existing?.logoPosition ?? "bottom-right"
    );
    if (!VALID_LOGO_POSITIONS.includes(positionValue as BrandLogoPosition)) {
      return NextResponse.json(
        { error: "Logo position must be bottom-right, bottom-left, or none." },
        { status: 400 }
      );
    }

    const scaleValue = formData ? formData.get("logoScale") : body.logoScale;
    const logoScale =
      scaleValue === null || scaleValue === undefined || scaleValue === ""
        ? (existing?.logoScale ?? 0.16)
        : Number(scaleValue);
    if (!Number.isFinite(logoScale) || logoScale < 0.05 || logoScale > 0.4) {
      return NextResponse.json(
        { error: "Logo scale must be between 0.05 and 0.4." },
        { status: 400 }
      );
    }

    const fields = {
      brandName: readString("brandName", existing?.brandName ?? ""),
      tagline: readString("tagline", existing?.tagline ?? ""),
      website: readString("website", existing?.website ?? ""),
      industryAndOfferings: readString(
        "industryAndOfferings",
        existing?.industryAndOfferings ?? ""
      ),
      visualStyle: readString("visualStyle", existing?.visualStyle ?? ""),
      brandColors: readString("brandColors", existing?.brandColors ?? ""),
      copyStyle: readString("copyStyle", existing?.copyStyle ?? ""),
      logoPosition: positionValue as BrandLogoPosition,
      logoScale,
    };

    let logoBuffer: Buffer | null = null;
    const logoEntry = formData?.get("logo");
    if (logoEntry instanceof File) {
      if (logoEntry.type !== "image/png") {
        return NextResponse.json(
          { error: "Brand logo must be a PNG file." },
          { status: 400 }
        );
      }
      if (logoEntry.size === 0 || logoEntry.size > MAX_LOGO_BYTES) {
        return NextResponse.json(
          { error: "Brand logo must be between 1 byte and 5 MB." },
          { status: 400 }
        );
      }
      logoBuffer = Buffer.from(await logoEntry.arrayBuffer());
      if (!logoBuffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
        return NextResponse.json(
          { error: "The uploaded file is not a valid PNG." },
          { status: 400 }
        );
      }
    }

    let logoUrl = existing?.logoUrl ?? "";
    if (logoBuffer) {
      const uploaded = await uploadBufferToCloudinary(logoBuffer, {
        folder: "postpulse-ai/brand-logos",
        publicId: `brand-logo-${user.userId}`,
        resourceType: "image",
      });
      logoUrl = uploaded.secureUrl;
    }

    const brandKit = await BrandKit.findOneAndUpdate(
      { userId: user.userId },
      {
        $set: {
          userId: user.userId,
          ...fields,
          logoUrl,
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();

    return NextResponse.json({ success: true, brandKit });
  } catch (error) {
    console.error("Save Brand Kit failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save Brand Kit." },
      { status: 500 }
    );
  }
}

export const POST = saveBrandKit;
export const PUT = saveBrandKit;
