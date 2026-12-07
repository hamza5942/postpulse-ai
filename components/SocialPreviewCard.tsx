"use client";

import { useRef, useState } from "react";
import {
  Bookmark,
  Globe,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
  Upload,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { PostDTO, SocialPlatform } from "./PostCard";
import {
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
} from "./PlatformIcons";

export interface PreviewAccountInfo {
  platform: SocialPlatform;
  accountName: string;
  accountHandle: string;
  avatarUrl?: string;
}

interface SocialPreviewCardProps {
  post: PostDTO;
  accounts: PreviewAccountInfo[];
  captions: {
    instagram: string;
    facebook: string;
    linkedin: string;
  };
  isEditing: boolean;
  onChangeCaption: (platform: SocialPlatform, value: string) => void;
  onMediaUpdated: (mediaUrl: string, mediaType: "image" | "video") => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

function renderHighlightedCaption(text: string) {
  const parts = text.split(/(#[\w\u0600-\u06FF]+)/g);
  return parts.map((part, idx) =>
    part.startsWith("#") ? (
      <span key={idx} className="text-sky-400 font-medium">
        {part}
      </span>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export default function SocialPreviewCard({
  post,
  accounts,
  captions,
  isEditing,
  onChangeCaption,
  onMediaUpdated,
  onNotify,
}: SocialPreviewCardProps) {
  const availablePlatforms: SocialPlatform[] =
    post.platforms.length > 0
      ? post.platforms
      : ["instagram", "facebook", "linkedin"];
  const [activePlatform, setActivePlatform] = useState<SocialPlatform>(
    availablePlatforms[0]
  );
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const account = accounts.find((a) => a.platform === activePlatform);

  const handleUploadMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("postId", post._id);
      const res = await apiFetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.mediaUrl) {
        throw new Error(data.error || "Media upload failed.");
      }
      onMediaUpdated(data.mediaUrl, data.mediaType);
      onNotify("Preview media updated!", "success");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Media upload failed.",
        "error"
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const renderMediaBlock = (aspectClass: string) => {
    if (post.format === "TEXT" && !post.mediaUrl) return null;

    if (post.mediaUrl) {
      return post.mediaType === "video" ? (
        <video
          src={post.mediaUrl}
          controls
          className={`w-full ${aspectClass} object-cover bg-black`}
        />
      ) : (
        <img
          src={post.mediaUrl}
          alt={post.topic}
          className={`w-full ${aspectClass} object-cover`}
        />
      );
    }

    return (
      <div
        className={`w-full ${aspectClass} bg-slate-900/80 border-y border-white/10 flex flex-col items-center justify-center p-6 text-center`}
      >
        <ImageIcon className="w-8 h-8 text-cyan-400/60 mb-2" />
        <p className="text-xs text-slate-300 font-medium">
          {post.format === "REEL"
            ? "Upload a 9:16 Reel MP4 to attach video"
            : "No media attached yet"}
        </p>
        <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 max-w-xs">
          {post.imagePrompt || post.topic}
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Platform Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {(["instagram", "facebook", "linkedin"] as SocialPlatform[]).map(
            (plat) => {
              const active = activePlatform === plat;
              const isTargeted = availablePlatforms.includes(plat);
              return (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setActivePlatform(plat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition flex items-center gap-1.5 border ${
                    active
                      ? "bg-cyan-500/20 text-white border-cyan-400/45 shadow-sm shadow-cyan-500/15"
                      : isTargeted
                        ? "bg-slate-900/50 text-slate-300 hover:text-white border-white/10"
                        : "bg-slate-900/30 text-slate-500 border-white/5"
                  }`}
                >
                  {plat === "instagram" && (
                    <InstagramIcon className="w-3.5 h-3.5 text-pink-400" />
                  )}
                  {plat === "facebook" && (
                    <FacebookIcon className="w-3.5 h-3.5 text-blue-400" />
                  )}
                  {plat === "linkedin" && (
                    <LinkedInIcon className="w-3.5 h-3.5 text-sky-400" />
                  )}
                  {plat}
                </button>
              );
            }
          )}
        </div>

        {post.format !== "TEXT" && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime"
              onChange={handleUploadMedia}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium bg-white/8 hover:bg-white/15 text-cyan-200 border border-white/15 transition"
            >
              {uploading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Upload className="w-3 h-3" />
              )}
              {uploading ? "Uploading..." : "Swap Media"}
            </button>
          </>
        )}
      </div>

      {/* Native Mockup Card */}
      <div className="rounded-2xl bg-[#0b1120]/90 border border-white/12 overflow-hidden shadow-2xl">
        {/* INSTAGRAM MOCKUP */}
        {activePlatform === "instagram" && (
          <div>
            <div className="px-4 py-3 flex items-center justify-between border-b border-white/8">
              <div className="flex items-center gap-2.5">
                {account?.avatarUrl ? (
                  <img
                    src={account.avatarUrl}
                    alt={account.accountName}
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-pink-500/60"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-violet-600 flex items-center justify-center text-xs font-bold text-white">
                    IG
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold text-white">
                    {account?.accountHandle
                      ? `@${account.accountHandle.replace(/^@/, "")}`
                      : account?.accountName || "@postpulse.ai"}
                  </p>
                  <p className="text-[10px] text-slate-400">Just now</p>
                </div>
              </div>
              <MoreHorizontal className="w-4 h-4 text-slate-400" />
            </div>

            {renderMediaBlock("aspect-square max-h-72")}

            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-slate-200">
                <div className="flex items-center gap-3.5">
                  <Heart className="w-5 h-5 hover:text-pink-400 transition" />
                  <MessageCircle className="w-5 h-5" />
                  <Send className="w-5 h-5" />
                </div>
                <Bookmark className="w-5 h-5" />
              </div>

              {isEditing ? (
                <textarea
                  rows={4}
                  value={captions.instagram}
                  onChange={(e) => onChangeCaption("instagram", e.target.value)}
                  className="glass-input w-full rounded-xl p-2.5 text-xs leading-relaxed"
                />
              ) : (
                <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                  <span className="font-semibold text-white mr-1.5">
                    {account?.accountHandle
                      ? account.accountHandle.replace(/^@/, "")
                      : "postpulse.ai"}
                  </span>
                  {renderHighlightedCaption(captions.instagram)}
                </p>
              )}
            </div>
          </div>
        )}

        {/* FACEBOOK MOCKUP */}
        {activePlatform === "facebook" && (
          <div>
            <div className="px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {account?.avatarUrl ? (
                  <img
                    src={account.avatarUrl}
                    alt={account.accountName}
                    className="w-9 h-9 rounded-full object-cover border border-blue-400/40"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-blue-600/30 border border-blue-400/40 flex items-center justify-center">
                    <FacebookIcon className="w-4 h-4 text-blue-400" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold text-white">
                    {account?.accountName || "Codex Solutions Page"}
                  </p>
                  <p className="text-[10px] text-slate-400 flex items-center gap-1">
                    Just now • <Globe className="w-2.5 h-2.5" />
                  </p>
                </div>
              </div>
              <MoreHorizontal className="w-4 h-4 text-slate-400" />
            </div>

            <div className="px-4 pb-3">
              {isEditing ? (
                <textarea
                  rows={4}
                  value={captions.facebook}
                  onChange={(e) => onChangeCaption("facebook", e.target.value)}
                  className="glass-input w-full rounded-xl p-2.5 text-xs leading-relaxed"
                />
              ) : (
                <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                  {captions.facebook}
                </p>
              )}
            </div>

            {renderMediaBlock("max-h-72")}

            <div className="px-4 py-2.5 border-t border-white/8 grid grid-cols-3 text-xs text-slate-400">
              <div className="flex items-center justify-center gap-1.5 py-1">
                <ThumbsUp className="w-3.5 h-3.5" />
                Like
              </div>
              <div className="flex items-center justify-center gap-1.5 py-1">
                <MessageCircle className="w-3.5 h-3.5" />
                Comment
              </div>
              <div className="flex items-center justify-center gap-1.5 py-1">
                <Share2 className="w-3.5 h-3.5" />
                Share
              </div>
            </div>
          </div>
        )}

        {/* LINKEDIN MOCKUP */}
        {activePlatform === "linkedin" && (
          <div>
            <div className="px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {account?.avatarUrl ? (
                  <img
                    src={account.avatarUrl}
                    alt={account.accountName}
                    className="w-9 h-9 rounded-full object-cover border border-sky-400/40"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-sky-600/30 border border-sky-400/40 flex items-center justify-center">
                    <LinkedInIcon className="w-4 h-4 text-sky-400" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold text-white">
                    {account?.accountName || "Codex Solutions"}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    AI &amp; Growth Automation
                  </p>
                  <p className="text-[10px] text-slate-500 flex items-center gap-1">
                    Just now • <Globe className="w-2.5 h-2.5" />
                  </p>
                </div>
              </div>
              <MoreHorizontal className="w-4 h-4 text-slate-400" />
            </div>

            <div className="px-4 pb-3">
              {isEditing ? (
                <textarea
                  rows={4}
                  value={captions.linkedin}
                  onChange={(e) => onChangeCaption("linkedin", e.target.value)}
                  className="glass-input w-full rounded-xl p-2.5 text-xs leading-relaxed"
                />
              ) : (
                <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                  {captions.linkedin}
                </p>
              )}
            </div>

            {renderMediaBlock("max-h-72")}

            <div className="px-4 py-2.5 border-t border-white/8 grid grid-cols-4 text-[11px] text-slate-400">
              <div className="flex items-center justify-center gap-1 py-1">
                <ThumbsUp className="w-3.5 h-3.5" />
                Like
              </div>
              <div className="flex items-center justify-center gap-1 py-1">
                <MessageCircle className="w-3.5 h-3.5" />
                Comment
              </div>
              <div className="flex items-center justify-center gap-1 py-1">
                <Repeat2 className="w-3.5 h-3.5" />
                Repost
              </div>
              <div className="flex items-center justify-center gap-1 py-1">
                <Send className="w-3.5 h-3.5" />
                Send
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
