"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  LayoutGrid,
  Loader2,
  PartyPopper,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Rocket,
  Sparkles,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { PostDTO, SocialPlatform } from "./PostCard";
import SocialPreviewCard, {
  type PreviewAccountInfo,
} from "./SocialPreviewCard";

interface BatchPreviewModalProps {
  open: boolean;
  previewPosts: PostDTO[];
  mode: "now" | "schedule";
  batchTopic: string;
  accounts: PreviewAccountInfo[];
  onClose: () => void;
  onPostsUpdated: (posts: PostDTO[]) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

const TOTAL_SECONDS = 10;

export default function BatchPreviewModal({
  open,
  previewPosts,
  mode,
  batchTopic,
  accounts,
  onClose,
  onPostsUpdated,
  onNotify,
}: BatchPreviewModalProps) {
  const [localPosts, setLocalPosts] = useState<PostDTO[]>(previewPosts);
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewAll, setViewAll] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [isPaused, setIsPaused] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const hasTriggeredPublishRef = useRef(false);
  const editedIdsRef = useRef<Set<string>>(new Set());
  const localPostsRef = useRef<PostDTO[]>(localPosts);

  useEffect(() => {
    localPostsRef.current = localPosts;
  }, [localPosts]);

  // Reset modal state only when opened with a new batch
  useEffect(() => {
    if (!open) return;
    setLocalPosts(previewPosts);
    setActiveIndex(0);
    setViewAll(false);
    setSecondsLeft(TOTAL_SECONDS);
    setIsPaused(mode === "schedule");
    setIsDeploying(false);
    setIsDone(false);
    hasTriggeredPublishRef.current = false;
    editedIdsRef.current = new Set();
  }, [open, previewPosts, mode]);

  const triggerBatchPublish = useCallback(async () => {
    if (hasTriggeredPublishRef.current) return;
    const current = localPostsRef.current;
    if (current.length === 0) return;

    hasTriggeredPublishRef.current = true;
    setIsDeploying(true);

    try {
      // Save any inline caption edits before publishing/scheduling
      if (editedIdsRef.current.size > 0) {
        await Promise.all(
          current
            .filter((p) => editedIdsRef.current.has(p._id))
            .map((p) =>
              apiFetch(`/api/posts/${p._id}`, {
                method: "PATCH",
                body: JSON.stringify({ captions: p.captions }),
              })
            )
        );
      }

      const res = await apiFetch("/api/posts/publish-batch", {
        method: "POST",
        body: JSON.stringify({
          postIds: current.map((p) => p._id),
          mode,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Batch action failed.");
      }

      if (Array.isArray(data.posts)) {
        setLocalPosts(data.posts);
        onPostsUpdated(data.posts);
      }

      if (mode === "schedule") {
        onNotify(
          data.message || `Scheduled ${current.length} post(s) successfully!`,
          "success"
        );
        onClose();
        return;
      }

      setIsDone(true);
      if (data.success) {
        onNotify(`All ${current.length} post(s) published live!`, "success");
      } else {
        onNotify("Batch finished with some platform errors.", "error");
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Batch execution failed.",
        "error"
      );
      setIsDone(true);
    } finally {
      setIsDeploying(false);
    }
  }, [mode, onClose, onNotify, onPostsUpdated]);

  // 10-second countdown timer (only in 'now' mode, gated by !isPaused && !isDeploying && !isDone)
  useEffect(() => {
    if (
      !open ||
      mode !== "now" ||
      isPaused ||
      isDeploying ||
      isDone ||
      localPosts.length === 0
    ) {
      return;
    }

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setTimeout(() => {
            void triggerBatchPublish();
          }, 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [open, mode, isPaused, isDeploying, isDone, localPosts.length, triggerBatchPublish]);

  if (!open || localPosts.length === 0) return null;

  const updatePostCaption = (
    postId: string,
    platform: SocialPlatform,
    value: string
  ) => {
    editedIdsRef.current.add(postId);
    setLocalPosts((prev) =>
      prev.map((p) =>
        p._id === postId
          ? { ...p, captions: { ...p.captions, [platform]: value } }
          : p
      )
    );
  };

  const updatePostMedia = (
    postId: string,
    mediaUrl: string,
    mediaType: "image" | "video"
  ) => {
    setLocalPosts((prev) =>
      prev.map((p) =>
        p._id === postId ? { ...p, mediaUrl, mediaType } : p
      )
    );
  };

  const handleRetrySinglePost = async (postId: string) => {
    setRetryingId(postId);
    try {
      const res = await apiFetch(`/api/posts/${postId}/publish`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.post) {
        setLocalPosts((prev) =>
          prev.map((p) => (p._id === postId ? data.post : p))
        );
        onPostsUpdated([data.post]);
      }
      if (data.success) {
        onNotify("Post published successfully!", "success");
      } else {
        onNotify(data.error || "Retry failed. Check platform details.", "error");
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Retry failed.",
        "error"
      );
    } finally {
      setRetryingId(null);
    }
  };

  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const progress = (secondsLeft / TOTAL_SECONDS) * circumference;

  const allSucceeded =
    isDone &&
    localPosts.every((p) => p.status === "published");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-5xl glass-panel rounded-3xl p-5 sm:p-7 space-y-5 relative my-auto border border-white/15 max-h-[92vh] overflow-y-auto">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent" />

        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-400/25 mb-1.5">
              <Sparkles className="w-3 h-3" />
              Batch Pre-Flight Preview Stage
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white">
              {isDeploying
                ? `Deploying ${localPosts.length} Post(s)...`
                : isDone
                  ? "Batch Deployment Complete"
                  : `✨ All ${localPosts.length} Post${localPosts.length > 1 ? "s" : ""} Created & Ready to Deploy`}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
              Campaign: {batchTopic}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isDeploying && !isDone) {
                onNotify("Saved generated posts as drafts in your queue.", "success");
              }
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 10-Second Launchpad Control Bar (Pre-Deploy) */}
        {!isDeploying && !isDone && (
          <div className="rounded-2xl bg-slate-900/75 border border-white/12 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {mode === "now" ? (
              <div className="flex items-center gap-3.5">
                <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                  <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                    <defs>
                      <linearGradient
                        id="batchRingGrad"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="#06b6d4" />
                        <stop offset="50%" stopColor="#3b82f6" />
                        <stop offset="100%" stopColor="#7c3aed" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="28"
                      cy="28"
                      r={radius}
                      fill="none"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="4.5"
                    />
                    <circle
                      cx="28"
                      cy="28"
                      r={radius}
                      fill="none"
                      stroke="url(#batchRingGrad)"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={circumference - progress}
                      className="transition-all duration-700 ease-linear"
                    />
                  </svg>
                  <span className="absolute text-sm font-bold text-white tabular-nums">
                    {secondsLeft}s
                  </span>
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-white">
                    {isPaused
                      ? "Timer paused — edit any post before publishing"
                      : `Auto-publishing all ${localPosts.length} post${localPosts.length > 1 ? "s" : ""} in ${secondsLeft}s...`}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Click Pause &amp; Edit to tweak captions, or OK to publish immediately.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center">
                  <CalendarClock className="w-5 h-5 text-violet-300" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-white">
                    Review &amp; Confirm Scheduled Batch ({localPosts.length} posts)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Edit any caption below, then click Confirm &amp; Schedule All.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void triggerBatchPublish()}
                className="btn-aurora px-4 py-2 rounded-xl text-xs flex items-center gap-1.5"
              >
                {mode === "now" ? (
                  <>
                    <Zap className="w-3.5 h-3.5" />
                    OK — Publish All Now ⚡
                  </>
                ) : (
                  <>
                    <CalendarClock className="w-3.5 h-3.5" />
                    Confirm &amp; Schedule All 🗓️
                  </>
                )}
              </button>

              {mode === "now" && (
                <button
                  type="button"
                  onClick={() => setIsPaused((v) => !v)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white/8 hover:bg-white/15 text-slate-100 border border-white/15 transition flex items-center gap-1.5"
                >
                  {isPaused ? (
                    <>
                      <Play className="w-3.5 h-3.5 text-emerald-400" />
                      Resume 10s Timer ▶️
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5 text-amber-300" />
                      <Pencil className="w-3 h-3 text-cyan-300" />
                      Pause &amp; Edit ✏️
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onNotify("Saved generated posts as drafts in your queue.", "success");
                  onClose();
                }}
                className="px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-rose-200 hover:bg-rose-500/15 border border-white/10 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Deploying Spinner */}
        {isDeploying && (
          <div className="rounded-2xl bg-cyan-500/10 border border-cyan-400/30 p-6 flex items-center justify-center gap-3">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            <span className="text-sm font-semibold text-white">
              Publishing {localPosts.length} post(s) across connected platforms...
            </span>
          </div>
        )}

        {/* Deployment Results Matrix */}
        {isDone && (
          <div className="space-y-3">
            {allSucceeded && (
              <div className="rounded-2xl bg-gradient-to-r from-emerald-500/18 via-cyan-500/15 to-violet-500/18 border border-emerald-400/35 px-4 py-3 flex items-center gap-3">
                <PartyPopper className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    All {localPosts.length} post(s) published live!
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {localPosts.map((p, idx) => {
                const firstUrl = Object.values(p.publishResults || {}).find(
                  (r) => r.success && r.postUrl
                )?.postUrl;

                return (
                  <div
                    key={p._id}
                    className="rounded-2xl bg-slate-900/65 border border-white/12 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-bold text-white">
                        Post {idx + 1}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate max-w-md">
                        {p.topic}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {Object.entries(p.publishResults || {}).map(
                          ([plat, res]) => (
                            <span
                              key={plat}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border capitalize ${
                                res.success
                                  ? "bg-emerald-500/12 text-emerald-200 border-emerald-400/25"
                                  : "bg-rose-500/12 text-rose-200 border-rose-400/25"
                              }`}
                            >
                              {res.success ? (
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <XCircle className="w-3 h-3 text-rose-400" />
                              )}
                              {plat}
                            </span>
                          )
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {p.status === "published" ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/18 text-emerald-200 border border-emerald-400/35 cursor-default select-none">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            Published Successfully ✓
                          </span>
                          {firstUrl && (
                            <a
                              href={firstUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/8 hover:bg-white/15 text-cyan-200 border border-white/15 transition"
                            >
                              View Live
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </>
                      ) : retryingId === p._id || p.status === "publishing" ? (
                        <button
                          type="button"
                          disabled
                          className="btn-aurora inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs opacity-70 cursor-not-allowed"
                        >
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Publishing...
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleRetrySinglePost(p._id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 border border-rose-400/35 transition"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Failed — Retry Publish 🔄
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-aurora px-5 py-2.5 rounded-xl text-xs flex items-center gap-1.5"
              >
                <Rocket className="w-3.5 h-3.5" />
                Done
              </button>
            </div>
          </div>
        )}

        {/* Multi-Post Preview Tabs + Grid Toggle */}
        {!isDeploying && !isDone && (
          <div className="space-y-4">
            {localPosts.length > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {localPosts.map((p, idx) => (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => {
                        setViewAll(false);
                        setActiveIndex(idx);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                        !viewAll && activeIndex === idx
                          ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/40"
                          : "bg-slate-900/50 text-slate-400 hover:text-white border-white/10"
                      }`}
                    >
                      Post {idx + 1}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setViewAll((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                    viewAll
                      ? "bg-violet-500/25 text-violet-100 border-violet-400/45"
                      : "bg-white/6 hover:bg-white/12 text-slate-300 border-white/10"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  {viewAll
                    ? "Single Post View"
                    : `View All ${localPosts.length} Together`}
                </button>
              </div>
            )}

            {viewAll ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {localPosts.map((p, idx) => (
                  <div
                    key={p._id}
                    className="rounded-2xl bg-slate-900/40 border border-white/10 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-cyan-300 px-1">
                      <span>Post {idx + 1}</span>
                      {mode === "schedule" && (
                        <span className="text-[11px] text-slate-400">
                          {new Date(p.scheduledAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                    <SocialPreviewCard
                      post={p}
                      accounts={accounts}
                      captions={p.captions}
                      isEditing={isPaused}
                      onChangeCaption={(plat, val) =>
                        updatePostCaption(p._id, plat, val)
                      }
                      onMediaUpdated={(url, mType) =>
                        updatePostMedia(p._id, url, mType)
                      }
                      onNotify={onNotify}
                    />
                  </div>
                ))}
              </div>
            ) : (
              (() => {
                const current = localPosts[activeIndex] || localPosts[0];
                return (
                  <SocialPreviewCard
                    post={current}
                    accounts={accounts}
                    captions={current.captions}
                    isEditing={isPaused}
                    onChangeCaption={(plat, val) =>
                      updatePostCaption(current._id, plat, val)
                    }
                    onMediaUpdated={(url, mType) =>
                      updatePostMedia(current._id, url, mType)
                    }
                    onNotify={onNotify}
                  />
                );
              })()
            )}
          </div>
        )}
      </div>
    </div>
  );
}
