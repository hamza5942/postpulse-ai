import mongoose, { Document, Model, Schema } from "mongoose";
import type { SocialPlatform } from "./SocialAccount";

export type PostFormat = "IMAGE" | "REEL" | "TEXT";
export type MediaType = "image" | "video" | "none";
export type PostStatus =
  | "draft"
  | "scheduled"
  | "publishing"
  | "published"
  | "failed";

export interface PublishResultEntry {
  success: boolean;
  postId?: string;
  postUrl?: string;
  error?: string;
}

export interface IScheduledPost extends Document {
  userId: mongoose.Types.ObjectId;
  batchId: string;
  topic: string;
  format: PostFormat;
  platforms: SocialPlatform[];
  captions: {
    instagram: string;
    facebook: string;
    linkedin: string;
  };
  reelScript?: {
    hook: string;
    body: string;
    cta: string;
  };
  imagePrompt: string;
  mediaUrl: string;
  mediaType: MediaType;
  scheduledAt: Date;
  publishingStartedAt?: Date;
  publishedAt?: Date;
  status: PostStatus;
  publishResults?: Record<string, PublishResultEntry>;
  createdAt: Date;
}

const ScheduledPostSchema = new Schema<IScheduledPost>({
  userId: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true,
  },
  batchId: { type: String, required: true, index: true },
  topic: { type: String, required: true },
  format: {
    type: String,
    enum: ["IMAGE", "REEL", "TEXT"],
    default: "IMAGE",
  },
  platforms: [
    {
      type: String,
      enum: ["instagram", "facebook", "linkedin"],
    },
  ],
  captions: {
    instagram: { type: String, default: "" },
    facebook: { type: String, default: "" },
    linkedin: { type: String, default: "" },
  },
  reelScript: {
    hook: { type: String, default: "" },
    body: { type: String, default: "" },
    cta: { type: String, default: "" },
  },
  imagePrompt: { type: String, default: "" },
  mediaUrl: { type: String, default: "" },
  mediaType: {
    type: String,
    enum: ["image", "video", "none"],
    default: "none",
  },
  scheduledAt: { type: Date, required: true, index: true },
  publishingStartedAt: { type: Date },
  publishedAt: { type: Date },
  status: {
    type: String,
    enum: ["draft", "scheduled", "publishing", "published", "failed"],
    default: "scheduled",
    index: true,
  },
  publishResults: {
    type: Schema.Types.Mixed,
    default: {},
  },
  createdAt: { type: Date, default: Date.now },
});

const ScheduledPost: Model<IScheduledPost> =
  mongoose.models.ScheduledPost ||
  mongoose.model<IScheduledPost>("ScheduledPost", ScheduledPostSchema);

export default ScheduledPost;
