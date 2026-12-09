import sharp from "sharp";
import type { BrandLogoPosition } from "@/models/BrandKit";

export async function applyBrandLogoOverlay(
  imageBuffer: Buffer,
  options: {
    logoUrl?: string;
    position: BrandLogoPosition;
    scale?: number;
  }
): Promise<Buffer> {
  const { logoUrl, position } = options;
  if (!logoUrl || position === "none") return imageBuffer;

  const logoUrlObject = new URL(logoUrl);
  if (
    logoUrlObject.protocol !== "https:" ||
    logoUrlObject.hostname !== "res.cloudinary.com"
  ) {
    throw new Error("Brand logo URL must be a Cloudinary HTTPS URL.");
  }

  const response = await fetch(logoUrlObject, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch brand logo: HTTP ${response.status}.`);
  }
  if (!response.headers.get("content-type")?.startsWith("image/")) {
    throw new Error("Cloudinary brand logo response was not an image.");
  }

  const logoBuffer = Buffer.from(await response.arrayBuffer());
  if (logoBuffer.length === 0 || logoBuffer.length > 5 * 1024 * 1024) {
    throw new Error("Cloudinary brand logo must be between 1 byte and 5 MB.");
  }

  const baseImage = sharp(imageBuffer);
  const { width, height } = await baseImage.metadata();
  if (!width || !height) {
    throw new Error("Generated image is missing width or height metadata.");
  }

  const requestedScale = options.scale ?? 0.16;
  const scale = Math.min(Math.max(requestedScale, 0.05), 0.4);
  const logoWidth = Math.max(1, Math.round(width * scale));
  const { data, info } = await sharp(logoBuffer)
    .resize({
      width: logoWidth,
      height: logoWidth,
      fit: "inside",
      withoutEnlargement: true,
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const alphaChannel = info.channels - 1;
  for (let index = alphaChannel; index < data.length; index += info.channels) {
    data[index] = Math.round(data[index] * 0.95);
  }

  const overlay = await sharp(data, {
    raw: {
      width: info.width,
      height: info.height,
      channels: info.channels,
    },
  })
    .png()
    .toBuffer();

  const padding = Math.min(36, Math.floor(Math.min(width, height) / 2));
  const left =
    position === "bottom-right"
      ? Math.max(0, width - info.width - padding)
      : padding;
  const top = Math.max(0, height - info.height - padding);

  return baseImage
    .composite([{ input: overlay, left, top }])
    .png()
    .toBuffer();
}
