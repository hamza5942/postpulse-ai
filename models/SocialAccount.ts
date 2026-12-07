import mongoose, { Document, Model, Schema } from "mongoose";

export type SocialPlatform = "instagram" | "facebook" | "linkedin";

export interface ISocialAccount extends Document {
  userId: mongoose.Types.ObjectId;
  platform: SocialPlatform;
  accountName: string;
  accountHandle: string;
  platformAccountId: string;
  accessToken: string;
  tokenExpiresAt?: Date;
  avatarUrl?: string;
  isConnected: boolean;
  updatedAt: Date;
}

const SocialAccountSchema = new Schema<ISocialAccount>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    platform: {
      type: String,
      enum: ["instagram", "facebook", "linkedin"],
      required: true,
    },
    accountName: { type: String, required: true },
    accountHandle: { type: String, default: "" },
    platformAccountId: { type: String, required: true },
    accessToken: { type: String, required: true },
    tokenExpiresAt: { type: Date },
    avatarUrl: { type: String, default: "" },
    isConnected: { type: Boolean, default: true },
  },
  { timestamps: true }
);

SocialAccountSchema.index(
  { userId: 1, platform: 1, platformAccountId: 1 },
  { unique: true }
);

const SocialAccount: Model<ISocialAccount> =
  mongoose.models.SocialAccount ||
  mongoose.model<ISocialAccount>("SocialAccount", SocialAccountSchema);

export default SocialAccount;
