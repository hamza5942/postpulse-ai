"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PartyPopper,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Rocket,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { PostDTO, PostFormat, SocialPlatform } from "./PostCard";
import {
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
} from "./PlatformIcons";
import SocialPreviewCard, {
  type PreviewAccountInfo,
} from "./SocialPreviewCard";

interface LiveDeploymentStageProps {
  open: boolean;
  topic: string;
  brandTone: string;
  format: PostFormat;
  platforms: SocialPlatform[];
  accounts: PreviewAccountInfo[];
  onClose: () => void;
  onPostCreatedOrUpdated: (post: PostDTO) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

type StagePhase = "generating" | "preview" | "deploying" | "done" | "error";

const TOTAL_COUNTDOWN = 10;

function formatPlatformList(platforms: SocialPlatform[]): string {
  const labels = platforms.map((p) =>
    p === "instagram" ? "Instagram" : p === "facebook" ? "Facebook" : "LinkedIn"
  );
  if (labels.length <= 1) return labels[0] || "";
  if (labels.length === 2) return `${labels[0]} & ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")} & ${labels[labels.length - 1]}`;
}

export default function LiveDeploymentStage({
  open,
  topic,
  brandTone,
  format,
  platforms,
  accounts,
  onClose,
  onPostCreatedOrUpdated,
  onNotify,
}: LiveDeploymentStageProps) {
  const [phase, setPhase] = useState<StagePhase>("generating");
  const [telemetryStep, setTelemetryStep] = useState(0);
  const [generationError, setGenerationError] = useState<string | null>(null);

  const [post, setPost] = useState<PostDTO | null>(null);
  const [summary, setSummary] = useState("");
  const [captions, setCaptions] = useState({
    instagram: "",
    facebook: "",
    linkedin: "",
  });

  // Countdown & Launchpad state
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_COUNTDOWN);
  const [isPaused, setIsPaused] = useState(false);
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  const [scheduleInput, setScheduleInput] = useState(() => {
    const d = new Date(Date.now() + 30 * 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Refs for timer safety & single-fire guarantee
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isPausedRef = useRef(false);
  const hasAutoFiredRef = useRef(false);
  const captionsRef = useRef(captions);
  const postRef = useRef(post);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    captionsRef.current = captions;
  }, [captions]);

  useEffect(() => {
    postRef.current = post;
  }, [post]);

  const clearCountdown = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const triggerPublish = useCallback(async () => {
    const currentPost = postRef.current;
    if (!currentPost) return;

    clearCountdown();
    setPhase("deploying");

    try {
      // Persist any inline caption edits before publishing
      await apiFetch(`/api/posts/${currentPost._id}`, {
        method: "PATCH",
        body: JSON.stringify({ captions: captionsRef.current }),
      });

      const res = await apiFetch(`/api/posts/${currentPost._id}/publish`, {
        method: "POST",
      });
      const data = await res.json();

      if (data.post) {
        setPost(data.post);
        onPostCreatedOrUpdated(data.post);
      }

      setPhase("done");
      if (data.success) {
        onNotify("Published live across selected channels!", "success");
      } else {
        onNotify(
          data.error || "Some platforms failed to publish. Review below.",
          "error"
        );
      }
    } catch (err) {
      setPhase("done");
      onNotify(
        err instanceof Error ? err.message : "Publishing failed.",
        "error"
      );
    }
  }, [clearCountdown, onNotify, onPostCreatedOrUpdated]);

  // Run AI generation telemetry & API call when modal opens
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    clearCountdown();
    hasAutoFiredRef.current = false;
    setPhase("generating");
    setTelemetryStep(0);
    setGenerationError(null);
    setPost(null);
    setSummary("");
    setSecondsLeft(TOTAL_COUNTDOWN);
    setIsPaused(false);
    setShowSchedulePicker(false);

    const stepTimers = [
      setTimeout(() => !cancelled && setTelemetryStep(1), 650),
      setTimeout(() => !cancelled && setTelemetryStep(2), 1600),
    ];

    (async () => {
      try {
        const res = await apiFetch("/api/posts/generate-preview", {
          method: "POST",
          body: JSON.stringify({ topic, brandTone, format, platforms }),
        });
        const data = await res.json();
        if (cancelled) return;

        if (!res.ok || !data.success || !data.post) {
          throw new Error(data.error || "Failed to generate post preview.");
        }

        setTelemetryStep(3);
        setPost(data.post);
        setCaptions(data.post.captions);
        setSummary(data.whatThisPostIsAbout || topic);
        onPostCreatedOrUpdated(data.post);

        setTimeout(() => {
          if (!cancelled) {
            setPhase("preview");
          }
        }, 450);
      } catch (err) {
        if (cancelled) return;
        setGenerationError(
          err instanceof Error ? err.message : "Generation failed."
        );
        setPhase("error");
      }
    })();

    return () => {
      cancelled = true;
      stepTimers.forEach(clearTimeout);
      clearCountdown();
    };
  }, [open, topic, brandTone, format, platforms, clearCountdown, onPostCreatedOrUpdated]);

  // 10-second countdown interval during 'preview' phase
  useEffect(() => {
    if (phase !== "preview") {
      clearCountdown();
      return;
    }

    timerRef.current = setInterval(() => {
      if (isPausedRef.current) return;

      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!hasAutoFiredRef.current) {
            hasAutoFiredRef.current = true;
            setTimeout(() => {
              void triggerPublish();
            }, 0);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearCountdown();
  }, [phase, clearCountdown, triggerPublish]);

  const handlePublishNowClick = () => {
    if (hasAutoFiredRef.current) return;
    hasAutoFiredRef.current = true;
    void triggerPublish();
  };

  const handleTogglePause = () => {
    setShowSchedulePicker(false);
    setIsPaused((prev) => !prev);
  };

  const handleOpenScheduleInstead = () => {
    setIsPaused(true);
    setShowSchedulePicker(true);
  };

  const handleSaveScheduleInstead = async () => {
    if (!post || !scheduleInput) return;
    setSavingSchedule(true);
    try {
      const scheduledAt = new Date(scheduleInput).toISOString();
      const res = await apiFetch(`/api/posts/${post._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          captions,
          status: "scheduled",
          scheduledAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to schedule post.");
      }
      if (data.post) {
        onPostCreatedOrUpdated(data.post);
      }
      onNotify("Post saved to scheduled queue!", "success");
      onClose();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Failed to schedule post.",
        "error"
      );
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleCancel = () => {
    clearCountdown();
    if (post && phase === "preview") {
      onNotify("Saved generated post as draft in your queue.", "success");
    }
    onClose();
  };

  if (!open) return null;

  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const progress = (secondsLeft / TOTAL_COUNTDOWN) * circumference;

  const telemetrySteps = [
    "🧠 Analyzing brief & brand angle...",
    "✍️ Writing tailored captions & hashtags for Instagram, Facebook & LinkedIn...",
    format === "TEXT"
      ? "📝 Formatting multi-platform post structure..."
      : "🎨 Generating & optimizing high-res media asset...",
    "✅ Post package assembled — entering Pre-Flight Preview",
  ];

  const publishResults = post?.publishResults || {};
  const allSucceeded =
    phase === "done" &&
    platforms.length > 0 &&
    platforms.every((p) => publishResults[p]?.success);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-3xl glass-panel rounded-3xl p-5 sm:p-7 space-y-5 relative my-auto border border-white/15">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent" />

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-400/25 mb-1.5">
              <Sparkles className="w-3 h-3" />
              Live AI Studio Launchpad
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white">
              {phase === "generating" && "Assembling Your Multi-Platform Post"}
              {phase === "preview" && "Pre-Flight Social Preview & Auto-Launch"}
              {phase === "deploying" && "Deploying Across Connected Channels"}
              {phase === "done" && "Deployment Feed Complete"}
              {phase === "error" && "Generation Interrupted"}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close launchpad"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* PHASE 1: REAL-TIME TELEMETRY */}
        {phase === "generating" && (
          <div className="space-y-4 py-2">
            <div className="rounded-2xl bg-slate-900/60 border border-white/10 px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                <strong className="text-cyan-300">Topic:</strong> {topic}
              </span>
              <span className="text-slate-600">•</span>
              <span>
                <strong className="text-violet-300">Tone:</strong> {brandTone}
              </span>
              <span className="text-slate-600">•</span>
              <span>
                <strong className="text-sky-300">Targets:</strong>{" "}
                {formatPlatformList(platforms)}
              </span>
            </div>

            <div className="space-y-2.5">
              {telemetrySteps.map((label, idx) => {
                const done = idx < telemetryStep;
                const active = idx === telemetryStep;
                return (
                  <div
                    key={label}
                    className={`rounded-2xl px-4 py-3 border transition flex items-center gap-3 text-xs sm:text-sm ${
                      done
                        ? "bg-emerald-500/10 border-emerald-400/25 text-emerald-200"
                        : active
                          ? "bg-cyan-500/12 border-cyan-400/35 text-white shadow-sm shadow-cyan-500/10"
                          : "bg-slate-900/40 border-white/8 text-slate-500"
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : active ? (
                      <Loader2 className="w-4 h-4 animate-spin text-cyan-400 shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-white/15 shrink-0" />
                    )}
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* GENERATION ERROR */}
        {phase === "error" && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/30 p-5 space-y-3">
            <div className="flex items-start gap-2.5 text-sm text-rose-200">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Could not generate post preview</p>
                <p className="text-xs text-rose-300/90 mt-1">
                  {generationError}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white transition"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* PHASE 2: PRE-FLIGHT PREVIEW + 10s LAUNCHPAD */}
        {phase === "preview" && post && (
          <div className="space-y-4">
            {/* 1-Line AI Summary Badge */}
            {summary && (
              <div className="rounded-2xl bg-gradient-to-r from-cyan-500/12 via-blue-500/10 to-violet-500/12 border border-cyan-400/25 px-4 py-2.5 text-xs text-slate-200">
                <span className="font-semibold text-cyan-300">
                  What this post is about:{" "}
                </span>
                {summary}
              </div>
            )}

            {/* Native Social Mockup */}
            <SocialPreviewCard
              post={post}
              accounts={accounts}
              captions={captions}
              isEditing={isPaused}
              onChangeCaption={(plat, val) =>
                setCaptions((prev) => ({ ...prev, [plat]: val }))
              }
              onMediaUpdated={(mediaUrl, mediaType) => {
                const updated = { ...post, mediaUrl, mediaType };
                setPost(updated);
                onPostCreatedOrUpdated(updated);
              }}
              onNotify={onNotify}
            />

            {/* 10-Second Launchpad Control Bar */}
            <div className="rounded-2xl bg-slate-900/75 border border-white/12 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {/* Circular SVG Countdown */}
                <div className="flex items-center gap-3.5">
                  <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                    <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                      <defs>
                        <linearGradient
                          id="launchpadRing"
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
                        cx="32"
                        cy="32"
                        r={radius}
                        fill="none"
                        stroke="rgba(255,255,255,0.1)"
                        strokeWidth="5"
                      />
                      <circle
                        cx="32"
                        cy="32"
                        r={radius}
                        fill="none"
                        stroke="url(#launchpadRing)"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={circumference - progress}
                        className="transition-all duration-700 ease-linear"
                      />
                    </svg>
                    <span className="absolute text-base font-bold text-white tabular-nums">
                      {secondsLeft}s
                    </span>
                  </div>

                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-white">
                      {isPaused
                        ? "Launch paused — edit captions or schedule"
                        : `Auto-publishing to ${formatPlatformList(platforms)} in ${secondsLeft}s...`}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isPaused
                        ? "Click Resume 10s Launch or Publish Now when ready."
                        : "Fires automatically at 0s unless paused or cancelled."}
                    </p>
                  </div>
                </div>

                {/* 4 Action Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePublishNowClick}
                    className="btn-aurora px-4 py-2 rounded-xl text-xs flex items-center gap-1.5"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Publish Now ⚡
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-white/8 hover:bg-white/15 text-slate-100 border border-white/15 transition flex items-center gap-1.5"
                  >
                    {isPaused ? (
                      <>
                        <Play className="w-3.5 h-3.5 text-emerald-400" />
                        Resume 10s Launch ▶️
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5 text-amber-300" />
                        <Pencil className="w-3 h-3 text-cyan-300" />
                        Pause &amp; Edit ✏️
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenScheduleInstead}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border border-violet-400/30 transition flex items-center gap-1.5"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    Schedule Instead 🗓️
                  </button>

                  <button
                    type="button"
                    onClick={handleCancel}
                    className="px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-rose-200 hover:bg-rose-500/15 border border-white/10 transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {/* Inline Schedule Picker when Schedule Instead is clicked */}
              {showSchedulePicker && (
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                    <CalendarClock className="w-4 h-4 text-violet-300 shrink-0" />
                    <input
                      type="datetime-local"
                      value={scheduleInput}
                      onChange={(e) => setScheduleInput(e.target.value)}
                      className="glass-input rounded-xl px-3 py-1.5 text-xs flex-1"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingSchedule}
                    onClick={handleSaveScheduleInstead}
                    className="btn-aurora px-4 py-2 rounded-xl text-xs flex items-center gap-1.5"
                  >
                    {savingSchedule ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CalendarClock className="w-3.5 h-3.5" />
                    )}
                    Save to Scheduled Queue
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PHASE 3 & 4: LIVE MULTI-PLATFORM DEPLOYMENT FEED */}
        {(phase === "deploying" || phase === "done") && (
          <div className="space-y-4 py-1">
            {allSucceeded && (
              <div className="rounded-2xl bg-gradient-to-r from-emerald-500/18 via-cyan-500/15 to-violet-500/18 border border-emerald-400/35 px-4 py-3 flex items-center gap-3">
                <PartyPopper className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    All channels published live!
                  </p>
                  <p className="text-xs text-emerald-200/80">
                    Your post is now live across {formatPlatformList(platforms)}.
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {platforms.map((plat) => {
                const res = publishResults[plat];
                const isDeploying = phase === "deploying";
                const succeeded = Boolean(res?.success);

                return (
                  <div
                    key={plat}
                    className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
                      isDeploying
                        ? "bg-cyan-500/10 border-cyan-400/30"
                        : succeeded
                          ? "bg-emerald-500/10 border-emerald-400/30"
                          : "bg-rose-500/10 border-rose-400/30"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-slate-900/70 border border-white/10 flex items-center justify-center">
                        {plat === "instagram" && (
                          <InstagramIcon className="w-4 h-4 text-pink-400" />
                        )}
                        {plat === "facebook" && (
                          <FacebookIcon className="w-4 h-4 text-blue-400" />
                        )}
                        {plat === "linkedin" && (
                          <LinkedInIcon className="w-4 h-4 text-sky-400" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white capitalize">
                          {plat}
                        </p>
                        <p
                          className={`text-xs ${
                            isDeploying
                              ? "text-cyan-300 animate-pulse"
                              : succeeded
                                ? "text-emerald-300"
                                : "text-rose-300"
                          }`}
                        >
                          {isDeploying
                            ? "Deploying..."
                            : succeeded
                              ? "Published Live ✅"
                              : `Failed ⚠️ — ${res?.error || "Publish error"}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isDeploying && (
                        <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                      )}
                      {!isDeploying && succeeded && res?.postUrl && (
                        <a
                          href={res.postUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/30 transition"
                        >
                          View Live Post
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {!isDeploying && !succeeded && (
                        <button
                          type="button"
                          onClick={handlePublishNowClick}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 transition"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Retry
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {phase === "done" && (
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
            )}
          </div>
        )}
      </div>
    </div>
  );
}
