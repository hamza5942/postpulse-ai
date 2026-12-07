"use client";

import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Clock,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Rocket,
  Save,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
} from "./PlatformIcons";

export type SocialPlatform = "instagram" | "facebook" | "linkedin";
export type PostFormat = "IMAGE" | "REEL" | "TEXT";
export type PostStatus =
  | "draft"
  | "scheduled"
  | "publishing"
  | "published"
  | "failed";

export interface PostDTO {
  _id: string;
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
  mediaType: "image" | "video" | "none";
  scheduledAt: string;
  status: PostStatus;
  publishResults?: Record<
    string,
    { success: boolean; postId?: string; postUrl?: string; error?: string }
  >;
}

interface PostCardProps {
  post: PostDTO;
  onUpdated: (updated: PostDTO) => void;
  onDeleted: (id: string) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

function toLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatCountdown(scheduledAtIso: string, nowMs: number): string {
  const diffMs = new Date(scheduledAtIso).getTime() - nowMs;
  if (Number.isNaN(diffMs)) return "";
  if (diffMs <= 0) return "Publishing soon...";
  const totalMins = Math.ceil(diffMs / 60_000);
  if (totalMins < 60) return `Publishes in ${totalMins}m`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) return mins > 0 ? `Publishes in ${hours}h ${mins}m` : `Publishes in ${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `Publishes in ${days}d ${remHours}h` : `Publishes in ${days}d`;
}

const STATUS_BADGE: Record<PostStatus, string> = {
  draft: "bg-slate-500/20 text-slate-300 border-slate-400/25",
  scheduled: "bg-cyan-500/15 text-cyan-300 border-cyan-400/30",
  publishing: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  published: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  failed: "bg-rose-500/15 text-rose-300 border-rose-400/30",
};

export default function PostCard({
  post,
  onUpdated,
  onDeleted,
  onNotify,
}: PostCardProps) {
  const [activeTab, setActiveTab] = useState<SocialPlatform>(
    post.platforms[0] || "instagram"
  );
  const [captions, setCaptions] = useState(post.captions);
  const [scheduledLocal, setScheduledLocal] = useState(() =>
    toLocalDateTimeInput(post.scheduledAt)
  );
  const [scriptOpen, setScriptOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const triggeredIdsRef = useRef(new Set<string>());
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (post.status !== "scheduled") return;
    const id = setInterval(() => setNowMs(Date.now()), 1_000);
    return () => clearInterval(id);
  }, [post.status]);

  useEffect(() => {
    if (
      post.status !== "scheduled" ||
      new Date(post.scheduledAt).getTime() > nowMs ||
      triggeredIdsRef.current.has(post._id)
    ) {
      return;
    }

    triggeredIdsRef.current.add(post._id);
    setPublishing(true);

    void (async () => {
      try {
        const res = await apiFetch("/api/cron/publish", { method: "POST" });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to publish scheduled post.");
        }

        const result = data.summary?.find(
          (item: { id: string }) => item.id === post._id
        );
        if (result) {
          onUpdated({
            ...post,
            status: result.status,
            publishResults: result.publishResults,
          });
          onNotify(
            result.status === "published"
              ? "Scheduled post published successfully."
              : "Scheduled post failed to publish. Check platform results.",
            result.status === "published" ? "success" : "error"
          );
          return;
        }

        const postsRes = await apiFetch("/api/posts");
        if (postsRes.ok) {
          const postsData = await postsRes.json();
          const updated = postsData.posts?.find(
            (item: PostDTO) => item._id === post._id
          );
          if (updated) onUpdated(updated);
        }
      } catch (err) {
        onNotify(
          err instanceof Error
            ? err.message
            : "Failed to publish scheduled post.",
          "error"
        );
      } finally {
        setPublishing(false);
      }
    })();
  }, [
    nowMs,
    onNotify,
    onUpdated,
    post,
  ]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await apiFetch(`/api/posts/${post._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          captions,
          scheduledAt: scheduledLocal
            ? new Date(scheduledLocal).toISOString()
            : post.scheduledAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save changes.");
      }
      onUpdated(data.post);
      onNotify("Post changes saved.", "success");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Failed to save changes.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePublishNow = async () => {
    setPublishing(true);
    try {
      // Save edits first so latest captions publish
      await apiFetch(`/api/posts/${post._id}`, {
        method: "PATCH",
        body: JSON.stringify({ captions }),
      });

      const res = await apiFetch(`/api/posts/${post._id}/publish`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.post) {
        onUpdated(data.post);
      }
      if (data.success) {
        onNotify("Published to selected platforms!", "success");
      } else {
        onNotify(
          data.error || "Publishing completed with errors. Check results.",
          "error"
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Publish failed.",
        "error"
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await apiFetch(`/api/posts/${post._id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Delete failed.");
      }
      onDeleted(post._id);
      onNotify("Post deleted from queue.", "success");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Delete failed.",
        "error"
      );
      setDeleting(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        throw new Error(data.error || "Upload failed.");
      }

      onUpdated({
        ...post,
        mediaUrl: data.mediaUrl,
        mediaType: data.mediaType,
      });
      onNotify("Media uploaded to Cloudinary!", "success");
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

  const resultEntries = Object.entries(post.publishResults || {});

  return (
    <article className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Top Row: Format Badge, Platforms, Schedule, Status */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold tracking-wide bg-white/8 text-slate-200 border border-white/10">
            {post.format === "IMAGE" && (
              <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
            )}
            {post.format === "REEL" && (
              <Clapperboard className="w-3.5 h-3.5 text-violet-400" />
            )}
            {post.format === "TEXT" && (
              <FileText className="w-3.5 h-3.5 text-sky-400" />
            )}
            {post.format}
          </span>

          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900/50 border border-white/10">
            {post.platforms.includes("instagram") && (
              <InstagramIcon className="w-3.5 h-3.5 text-pink-400" />
            )}
            {post.platforms.includes("facebook") && (
              <FacebookIcon className="w-3.5 h-3.5 text-blue-400" />
            )}
            {post.platforms.includes("linkedin") && (
              <LinkedInIcon className="w-3.5 h-3.5 text-sky-400" />
            )}
          </div>

          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border ${STATUS_BADGE[post.status]}`}
          >
            {post.status}
          </span>

          {post.status === "scheduled" && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-sky-500/15 text-sky-300 border border-sky-400/25">
              <Clock className="w-3 h-3" />
              {formatCountdown(post.scheduledAt, nowMs)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <input
            type="datetime-local"
            value={scheduledLocal}
            onChange={(e) => setScheduledLocal(e.target.value)}
            aria-label="Scheduled date and time"
            className="glass-input rounded-lg px-2.5 py-1 text-xs text-slate-200"
          />
        </div>
      </div>

      {/* Media Preview + Upload */}
      {post.format !== "TEXT" && (
        <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3 flex flex-col sm:flex-row gap-3 items-center">
          {post.mediaUrl ? (
            post.mediaType === "video" ? (
              <video
                src={post.mediaUrl}
                controls
                className="w-full sm:w-36 h-36 rounded-lg object-cover bg-black border border-white/10 shrink-0"
              />
            ) : (
              <img
                src={post.mediaUrl}
                alt={post.topic}
                className="w-full sm:w-32 h-32 rounded-lg object-cover border border-white/10 shrink-0"
              />
            )
          ) : (
            <div className="w-full sm:w-32 h-28 rounded-lg border border-dashed border-white/15 bg-slate-900/40 flex flex-col items-center justify-center text-center p-2 shrink-0">
              {post.format === "REEL" ? (
                <Clapperboard className="w-6 h-6 text-violet-400/70 mb-1" />
              ) : (
                <ImageIcon className="w-6 h-6 text-cyan-400/70 mb-1" />
              )}
              <span className="text-[11px] text-slate-400">
                {post.format === "REEL" ? "No Reel MP4 yet" : "No graphic yet"}
              </span>
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-2 w-full">
            <p className="text-xs text-slate-300 line-clamp-2">
              <span className="text-slate-400 font-medium">Art Direction: </span>
              {post.imagePrompt || post.topic}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/14 text-cyan-200 border border-white/15 transition"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Uploading to Cloudinary...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  Swap Image / Upload Reel MP4
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Collapsible AI Reel Script */}
      {post.reelScript &&
        (post.reelScript.hook ||
          post.reelScript.body ||
          post.reelScript.cta) && (
          <div className="rounded-xl bg-violet-500/10 border border-violet-400/25 overflow-hidden">
            <button
              type="button"
              onClick={() => setScriptOpen((v) => !v)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-semibold text-violet-200 hover:bg-violet-500/10 transition"
            >
              <span className="flex items-center gap-1.5">
                <Clapperboard className="w-3.5 h-3.5 text-violet-300" />
                AI Reel Script (3s Hook + 15s Spoken + CTA)
              </span>
              {scriptOpen ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {scriptOpen && (
              <div className="px-3.5 pb-3 pt-1 space-y-1.5 text-xs text-slate-200 border-t border-violet-400/15">
                <p>
                  <strong className="text-violet-300">Hook:</strong>{" "}
                  {post.reelScript.hook}
                </p>
                <p>
                  <strong className="text-violet-300">Body:</strong>{" "}
                  {post.reelScript.body}
                </p>
                <p>
                  <strong className="text-violet-300">CTA:</strong>{" "}
                  {post.reelScript.cta}
                </p>
              </div>
            )}
          </div>
        )}

      {/* Platform Caption Tabs */}
      <div>
        <div className="flex items-center gap-1.5 mb-2">
          {(["instagram", "facebook", "linkedin"] as SocialPlatform[]).map(
            (platform) => {
              const active = activeTab === platform;
              return (
                <button
                  key={platform}
                  type="button"
                  onClick={() => setActiveTab(platform)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition flex items-center gap-1.5 ${
                    active
                      ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/35"
                      : "bg-slate-900/40 text-slate-400 hover:text-slate-200 border border-white/8"
                  }`}
                >
                  {platform === "instagram" && (
                    <InstagramIcon className="w-3.5 h-3.5 text-pink-400" />
                  )}
                  {platform === "facebook" && (
                    <FacebookIcon className="w-3.5 h-3.5 text-blue-400" />
                  )}
                  {platform === "linkedin" && (
                    <LinkedInIcon className="w-3.5 h-3.5 text-sky-400" />
                  )}
                  {platform}
                </button>
              );
            }
          )}
        </div>

        <textarea
          rows={4}
          value={captions[activeTab] || ""}
          onChange={(e) =>
            setCaptions((prev) => ({
              ...prev,
              [activeTab]: e.target.value,
            }))
          }
          className="glass-input w-full rounded-xl p-3 text-xs sm:text-sm leading-relaxed resize-y"
        />
      </div>

      {/* Publish Results */}
      {resultEntries.length > 0 && (
        <div className="rounded-xl bg-slate-950/50 border border-white/10 p-2.5 space-y-1.5">
          {resultEntries.map(([plat, res]) => (
            <div
              key={plat}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-1.5 capitalize">
                {res.success ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                )}
                <span className="font-medium text-slate-200">{plat}:</span>
                <span
                  className={res.success ? "text-emerald-300" : "text-rose-300"}
                >
                  {res.success ? "Published" : res.error || "Failed"}
                </span>
              </div>
              {res.postUrl && (
                <a
                  href={res.postUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
                >
                  View <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/8">
        <button
          type="button"
          disabled={deleting}
          onClick={handleDelete}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/20 transition"
        >
          {deleting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Trash2 className="w-3.5 h-3.5" />
          )}
          Delete
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/14 border border-white/15 transition"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5 text-cyan-300" />
            )}
            Save Changes
          </button>

          {post.status === "published" ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/18 text-emerald-200 border border-emerald-400/35 cursor-default select-none">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                Published Successfully ✓
              </span>
              {(() => {
                const firstUrl = Object.values(post.publishResults || {}).find(
                  (r) => r.success && r.postUrl
                )?.postUrl;
                if (!firstUrl) return null;
                return (
                  <a
                    href={firstUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/8 hover:bg-white/15 text-cyan-200 border border-white/15 transition"
                  >
                    View Live
                    <ExternalLink className="w-3 h-3" />
                  </a>
                );
              })()}
            </div>
          ) : publishing || post.status === "publishing" ? (
            <button
              type="button"
              disabled
              className="btn-aurora inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs opacity-70 cursor-not-allowed"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Publishing...
            </button>
          ) : post.status === "failed" ? (
            <button
              type="button"
              onClick={handlePublishNow}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 border border-rose-400/35 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Failed — Retry Publish 🔄
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePublishNow}
              className="btn-aurora inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs"
            >
              <Rocket className="w-3.5 h-3.5" />
              Publish Now
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
