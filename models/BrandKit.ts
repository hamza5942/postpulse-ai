import mongoose, { Document, Model, Schema } from "mongoose";

export type BrandLogoPosition = "bottom-right" | "bottom-left" | "none";

export interface BrandKitFields {
  brandName: string;
  tagline: string;
  website: string;
  industryAndOfferings: string;
  visualStyle: string;
  brandColors: string;
  copyStyle: string;
  logoUrl: string;
  logoPosition: BrandLogoPosition;
  logoScale: number;
}

export interface IBrandKit extends Document, BrandKitFields {
  userId: mongoose.Types.ObjectId;
}

const BrandKitSchema = new Schema<IBrandKit>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    brandName: { type: String, default: "", trim: true },
    tagline: { type: String, default: "", trim: true },
    website: { type: String, default: "", trim: true },
    industryAndOfferings: { type: String, default: "", trim: true },
    visualStyle: { type: String, default: "", trim: true },
    brandColors: { type: String, default: "", trim: true },
    copyStyle: { type: String, default: "", trim: true },
    logoUrl: { type: String, default: "" },
    logoPosition: {
      type: String,
      enum: ["bottom-right", "bottom-left", "none"],
      default: "bottom-right",
    },
    logoScale: { type: Number, min: 0.05, max: 0.4, default: 0.16 },
  },
  { timestamps: true }
);

const BrandKit: Model<IBrandKit> =
  mongoose.models.BrandKit ||
  mongoose.model<IBrandKit>("BrandKit", BrandKitSchema);

export default BrandKit;
