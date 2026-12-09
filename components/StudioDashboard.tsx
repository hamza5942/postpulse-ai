"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Clock,
  FileText,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Link2,
  ListTree,
  Loader2,
  LogOut,
  Palette,
  Rocket,
  Sparkles,
  Unplug,
  X,
} from "lucide-react";
import {
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
} from "./PlatformIcons";
import {
  apiFetch,
  getStoredToken,
  setStoredToken,
  withEmbedParam,
} from "@/lib/api";
import PostCard, {
  type PostDTO,
  type PostFormat,
  type SocialPlatform,
} from "./PostCard";
import BatchPreviewModal from "./BatchPreviewModal";
import BrandKitSettings from "./BrandKitSettings";

interface UserInfo {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface SocialAccountDTO {
  _id: string;
  platform: SocialPlatform;
  accountName: string;
  accountHandle: string;
  platformAccountId: string;
  avatarUrl?: string;
  isConnected: boolean;
}

const BRAND_TONES = [
  "Authority & B2B",
  "High-Energy Promo",
  "Educational",
  "Conversational",
];

const POST_COUNTS = [1, 2, 3, 5];

const CADENCE_OPTIONS = [
  { label: "Every 1h", hours: 1 },
  { label: "Every 6h", hours: 6 },
  { label: "Daily (24h)", hours: 24 },
];

function formatLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultStartDateTime(): string {
  return formatLocalInput(new Date(Date.now() + 15 * 60 * 1000));
}

export default function StudioDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEmbed = searchParams.get("embed") === "true";

  const [user, setUser] = useState<UserInfo | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [accounts, setAccounts] = useState<SocialAccountDTO[]>([]);
  const [posts, setPosts] = useState<PostDTO[]>([]);

  // Batch / Composer Form State
  const [publishMode, setPublishMode] = useState<"now" | "schedule">("now");
  const [topic, setTopic] = useState("");
  const [brandTone, setBrandTone] = useState(BRAND_TONES[0]);
  const [count, setCount] = useState(1);
  const [format, setFormat] = useState<PostFormat>("IMAGE");
  const [platforms, setPlatforms] = useState<SocialPlatform[]>([
    "instagram",
    "facebook",
    "linkedin",
  ]);
  const [startDateTime, setStartDateTime] = useState(defaultStartDateTime);
  const [intervalHours, setIntervalHours] = useState(24);
  const [generating, setGenerating] = useState(false);
  const isGeneratingRef = useRef(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewPosts, setPreviewPosts] = useState<PostDTO[]>([]);
  const [previewTopic, setPreviewTopic] = useState("");
  const [brandKitOpen, setBrandKitOpen] = useState(false);

  // Queue View State
  const [filterStatus, setFilterStatus] = useState<
    "all" | "scheduled" | "published" | "failed"
  >("all");
  const [viewMode, setViewMode] = useState<"cards" | "timeline">("cards");

  // Token Connect Modal (for Meta Graph API Explorer)
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [metaTokenInput, setMetaTokenInput] = useState("");
  const [connectingToken, setConnectingToken] = useState(false);

  // Toast Notification
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const notify = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 4500);
    },
    []
  );

  const loadWorkspaceData = useCallback(async () => {
    const [accRes, postsRes] = await Promise.all([
      apiFetch("/api/accounts"),
      apiFetch("/api/posts"),
    ]);

    if (accRes.ok) {
      const accData = await accRes.json();
      setAccounts(accData.accounts || []);
    }
    if (postsRes.ok) {
      const postData = await postsRes.json();
      setPosts(postData.posts || []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch("/api/me");
        if (!res.ok) {
          if (active) router.replace(withEmbedParam("/login", isEmbed));
          return;
        }
        const data = await res.json();
        if (active) {
          setUser(data.user);
          await loadWorkspaceData();
        }
      } catch {
        if (active) router.replace(withEmbedParam("/login", isEmbed));
      } finally {
        if (active) setAuthChecking(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [router, isEmbed, loadWorkspaceData]);

  useEffect(() => {
    const connected = searchParams.get("connected");
    const oauthErr = searchParams.get("oauth_error");
    if (connected) {
      notify(`Connected ${connected} channel successfully!`, "success");
    } else if (oauthErr) {
      notify(oauthErr, "error");
    }
  }, [searchParams, notify]);

  // Poll /api/posts every 20 seconds so scheduled posts flip to Published live
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(async () => {
      try {
        const res = await apiFetch("/api/posts");
        if (res.ok) {
          const data = await res.json();
          setPosts(data.posts || []);
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 20_000);
    return () => clearInterval(interval);
  }, [user]);

  const handleSignOut = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setStoredToken(null);
    router.push(withEmbedParam("/login", isEmbed));
  };

  const togglePlatform = (p: SocialPlatform) => {
    setPlatforms((prev) => {
      if (prev.includes(p)) {
        return prev.length > 1 ? prev.filter((item) => item !== p) : prev;
      }
      return [...prev, p];
    });
  };

  const applyQuickSchedule = (
    preset: "30m" | "1h" | "tomorrow10" | "tomorrow19"
  ) => {
    const now = new Date();
    let target = new Date(now);
    if (preset === "30m") {
      target = new Date(now.getTime() + 30 * 60_000);
    } else if (preset === "1h") {
      target = new Date(now.getTime() + 60 * 60_000);
    } else if (preset === "tomorrow10") {
      target.setDate(target.getDate() + 1);
      target.setHours(10, 0, 0, 0);
    } else if (preset === "tomorrow19") {
      target.setDate(target.getDate() + 1);
      target.setHours(19, 0, 0, 0);
    }
    setStartDateTime(formatLocalInput(target));
  };

  const handleGenerateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGeneratingRef.current) return;

    if (!topic.trim()) {
      notify("Please enter a Topic / Offer Brief first.", "error");
      return;
    }

    isGeneratingRef.current = true;
    setGenerating(true);

    try {
      const safeCount = Math.min(Math.max(Number(count) || 1, 1), 10);
      const scheduledAtIso =
        publishMode === "schedule" && startDateTime
          ? new Date(startDateTime).toISOString()
          : undefined;

      const res = await apiFetch("/api/posts/generate-batch-preview", {
        method: "POST",
        body: JSON.stringify({
          topic,
          brandTone,
          count: safeCount,
          format,
          platforms,
          mode: publishMode,
          scheduledAt: scheduledAtIso,
          intervalHours,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success || !Array.isArray(data.posts)) {
        throw new Error(data.error || "Batch generation failed.");
      }

      setPosts((prev) => [...data.posts, ...prev]);
      setPreviewPosts(data.posts);
      setPreviewTopic(topic);
      setPreviewOpen(true);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Batch generation failed.",
        "error"
      );
    } finally {
      isGeneratingRef.current = false;
      setGenerating(false);
    }
  };

  const handleConnectOAuth = (provider: "meta" | "linkedin") => {
    const token = getStoredToken();
    const params = new URLSearchParams();
    if (isEmbed) params.set("embed", "true");
    if (token) params.set("token", token);
    const qs = params.toString();
    window.location.href = `/api/auth/${provider}${qs ? `?${qs}` : ""}`;
  };

  const handleDisconnect = async (accountId: string) => {
    try {
      const res = await apiFetch(`/api/accounts/${accountId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to disconnect account.");
      setAccounts((prev) => prev.filter((a) => a._id !== accountId));
      notify("Channel disconnected.", "success");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Disconnect failed.",
        "error"
      );
    }
  };

  const handleConnectMetaToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metaTokenInput.trim()) return;
    setConnectingToken(true);
    try {
      const res = await apiFetch("/api/accounts/connect-token", {
        method: "POST",
        body: JSON.stringify({ accessToken: metaTokenInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to connect Meta token.");
      }
      await loadWorkspaceData();
      setMetaTokenInput("");
      setTokenModalOpen(false);
      notify(
        `Connected ${data.connectedCount} Meta channel(s) successfully!`,
        "success"
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Token connection failed.",
        "error"
      );
    } finally {
      setConnectingToken(false);
    }
  };

  const filteredPosts = useMemo(() => {
    if (filterStatus === "all") return posts;
    return posts.filter((p) => p.status === filterStatus);
  }, [posts, filterStatus]);

  const stats = useMemo(() => {
    const scheduled = posts.filter((p) => p.status === "scheduled").length;
    const published = posts.filter((p) => p.status === "published").length;
    return {
      connected: accounts.length,
      scheduled,
      published,
    };
  }, [accounts.length, posts]);

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-panel rounded-3xl px-8 py-6 flex items-center gap-3">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
          <span className="text-sm text-slate-200 font-medium">
            Loading PostPulse AI Studio...
          </span>
        </div>
      </div>
    );
  }

  const channelMeta: {
    platform: SocialPlatform;
    label: string;
    oauth: "meta" | "linkedin";
    icon: React.ReactNode;
    accent: string;
  }[] = [
    {
      platform: "instagram",
      label: "Instagram Business",
      oauth: "meta",
      icon: <InstagramIcon className="w-5 h-5 text-pink-400" />,
      accent: "from-pink-500/20 to-violet-500/20 border-pink-400/25",
    },
    {
      platform: "facebook",
      label: "Facebook Page",
      oauth: "meta",
      icon: <FacebookIcon className="w-5 h-5 text-blue-400" />,
      accent: "from-blue-500/20 to-cyan-500/20 border-blue-400/25",
    },
    {
      platform: "linkedin",
      label: "LinkedIn Profile",
      oauth: "linkedin",
      icon: <LinkedInIcon className="w-5 h-5 text-sky-400" />,
      accent: "from-sky-500/20 to-indigo-500/20 border-sky-400/25",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 glass-panel rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm border ${
            toast.type === "success"
              ? "border-emerald-400/35 text-emerald-200"
              : "border-rose-400/35 text-rose-200"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Top Glass Header */}
      <header
        className={`sticky top-0 z-30 glass-panel border-x-0 border-t-0 ${
          isEmbed ? "px-4 py-2.5" : "px-4 sm:px-8 py-3.5"
        }`}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="PostPulse AI"
              className={isEmbed ? "h-7 object-contain" : "h-9 object-contain"}
            />
            {isEmbed && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
                CRM Frame
              </span>
            )}
          </div>

          {/* Live Stats Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-full bg-slate-900/60 border border-white/10 text-xs flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-400">Connected:</span>
              <strong className="text-white">{stats.connected}</strong>
            </div>
            <div className="px-3 py-1.5 rounded-full bg-slate-900/60 border border-white/10 text-xs flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-slate-400">Scheduled:</span>
              <strong className="text-white">{stats.scheduled}</strong>
            </div>
            <div className="px-3 py-1.5 rounded-full bg-slate-900/60 border border-white/10 text-xs flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-violet-400" />
              <span className="text-slate-400">Published:</span>
              <strong className="text-white">{stats.published}</strong>
            </div>

            {user && !isEmbed && (
              <span className="hidden md:inline-block text-xs text-slate-400 px-2">
                {user.email}
              </span>
            )}

            <button
              type="button"
              onClick={() => setBrandKitOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-100 transition hover:border-cyan-300/45 hover:bg-cyan-400/20"
            >
              <Palette className="h-3.5 w-3.5" />
              Brand Kit
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-200 border border-white/15 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
        {/* Connected Channels Glass Strip */}
        <section aria-label="Connected Social Channels">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {channelMeta.map((ch) => {
              const acc = accounts.find((a) => a.platform === ch.platform);
              return (
                <div
                  key={ch.platform}
                  className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {acc?.avatarUrl ? (
                      <img
                        src={acc.avatarUrl}
                        alt={acc.accountName}
                        className="w-10 h-10 rounded-xl object-cover border border-white/15 shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-10 h-10 rounded-xl bg-gradient-to-br ${ch.accent} border flex items-center justify-center shrink-0`}
                      >
                        {ch.icon}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        {ch.label}
                      </p>
                      {acc ? (
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                          <p className="text-sm font-semibold text-white truncate">
                            {acc.accountName}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 mt-0.5">
                          Not connected
                        </p>
                      )}
                    </div>
                  </div>

                  {acc ? (
                    <button
                      type="button"
                      onClick={() => handleDisconnect(acc._id)}
                      title="Disconnect account"
                      className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 transition shrink-0"
                    >
                      <Unplug className="w-4 h-4" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {ch.oauth === "meta" && (
                        <button
                          type="button"
                          onClick={() => setTokenModalOpen(true)}
                          title="Connect using Graph API Explorer token"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border border-violet-400/30 transition"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Token
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleConnectOAuth(ch.oauth)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/30 transition"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Connect
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Main 2-Column Studio Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column — AI Batch Campaign Studio */}
          <section className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-lg font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-cyan-400" />
                  AI Batch Campaign Studio
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Generate tailored multi-platform posts, visuals &amp; Reel scripts
                </p>
              </div>
            </div>

            <form onSubmit={handleGenerateBatch} className="space-y-4">
              {/* Publishing Mode Toggle */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Publishing Mode
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-900/60 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setPublishMode("now")}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                      publishMode === "now"
                        ? "bg-gradient-to-r from-cyan-500/30 to-blue-500/30 text-white border border-cyan-400/45 shadow-sm shadow-cyan-500/20"
                        : "text-slate-400 hover:text-slate-200 border border-transparent"
                    }`}
                  >
                    <Rocket className="w-3.5 h-3.5 text-cyan-300" />
                    Post Now 🚀
                  </button>
                  <button
                    type="button"
                    onClick={() => setPublishMode("schedule")}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                      publishMode === "schedule"
                        ? "bg-gradient-to-r from-violet-500/30 to-indigo-500/30 text-white border border-violet-400/45 shadow-sm shadow-violet-500/20"
                        : "text-slate-400 hover:text-slate-200 border border-transparent"
                    }`}
                  >
                    <CalendarClock className="w-3.5 h-3.5 text-violet-300" />
                    Schedule Later 🗓️
                  </button>
                </div>
              </div>

              {/* Topic / Offer Brief */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Topic / Offer Brief
                </label>
                <textarea
                  rows={3}
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Launch our Q4 AI Automation Audit for SaaS founders — 50% faster onboarding, book a free 15-min strategy call."
                  className="glass-input w-full rounded-xl p-3 text-sm resize-y"
                />
              </div>

              {/* Brand Tone */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Brand Tone
                </label>
                <select
                  value={brandTone}
                  onChange={(e) => setBrandTone(e.target.value)}
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                >
                  {BRAND_TONES.map((t) => (
                    <option key={t} value={t} className="bg-slate-900">
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* Number of Posts Selector (1, 2, 3, 5 + custom 1-10) */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Number of Posts
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {POST_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCount(n)}
                      className={`py-2 rounded-xl text-xs font-semibold transition border ${
                        count === n
                          ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/45 shadow-sm shadow-cyan-500/20"
                          : "bg-slate-900/50 text-slate-400 hover:text-slate-200 border-white/10"
                      }`}
                    >
                      {n} {n === 1 ? "post" : "posts"}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={count}
                    onChange={(e) =>
                      setCount(
                        Math.min(Math.max(Number(e.target.value) || 1, 1), 10)
                      )
                    }
                    aria-label="Custom number of posts (1-10)"
                    className="glass-input rounded-xl px-2 py-1.5 text-xs text-center font-semibold"
                  />
                </div>
              </div>

              {/* Post Format Segmented Toggle */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Post Format
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        value: "IMAGE",
                        label: "Image Post",
                        icon: <ImageIcon className="w-3.5 h-3.5" />,
                      },
                      {
                        value: "REEL",
                        label: "Reel + Script",
                        icon: <Clapperboard className="w-3.5 h-3.5" />,
                      },
                      {
                        value: "TEXT",
                        label: "Text Only",
                        icon: <FileText className="w-3.5 h-3.5" />,
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFormat(opt.value)}
                      className={`py-2 px-2.5 rounded-xl text-xs font-semibold transition border flex items-center justify-center gap-1.5 ${
                        format === opt.value
                          ? "bg-violet-500/25 text-violet-100 border-violet-400/45"
                          : "bg-slate-900/50 text-slate-400 hover:text-slate-200 border-white/10"
                      }`}
                    >
                      {opt.icon}
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Platforms Multi-Select */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Target Platforms
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: "instagram",
                        label: "Instagram",
                        icon: <InstagramIcon className="w-3.5 h-3.5 text-pink-400" />,
                      },
                      {
                        id: "facebook",
                        label: "Facebook",
                        icon: <FacebookIcon className="w-3.5 h-3.5 text-blue-400" />,
                      },
                      {
                        id: "linkedin",
                        label: "LinkedIn",
                        icon: <LinkedInIcon className="w-3.5 h-3.5 text-sky-400" />,
                      },
                    ] as const
                  ).map((p) => {
                    const selected = platforms.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePlatform(p.id)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold transition border flex items-center justify-center gap-1.5 ${
                          selected
                            ? "bg-cyan-500/18 text-white border-cyan-400/45"
                            : "bg-slate-900/40 text-slate-500 border-white/8"
                        }`}
                      >
                        {p.icon}
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Schedule Controls (only in Schedule Later mode) */}
              {publishMode === "schedule" && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Schedule Date &amp; Time (Local Timezone)
                    </label>
                    <input
                      type="datetime-local"
                      value={startDateTime}
                      onChange={(e) => setStartDateTime(e.target.value)}
                      className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-2">
                      {(
                        [
                          { id: "30m", label: "+30 mins" },
                          { id: "1h", label: "+1 hour" },
                          { id: "tomorrow10", label: "Tomorrow 10 AM" },
                          { id: "tomorrow19", label: "Tomorrow 7 PM" },
                        ] as const
                      ).map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => applyQuickSchedule(chip.id)}
                          className="py-1.5 px-2 rounded-lg text-[11px] font-medium bg-white/6 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-200 border border-white/10 transition"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {count > 1 && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Posting Cadence
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {CADENCE_OPTIONS.map((cad) => (
                          <button
                            key={cad.hours}
                            type="button"
                            onClick={() => setIntervalHours(cad.hours)}
                            className={`py-1.5 px-2 rounded-xl text-[11px] font-semibold transition border ${
                              intervalHours === cad.hours
                                ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/40"
                                : "bg-slate-900/50 text-slate-400 hover:text-slate-200 border-white/10"
                            }`}
                          >
                            {cad.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={generating}
                className="btn-aurora w-full rounded-2xl py-3.5 px-5 text-sm flex items-center justify-center gap-2 mt-2"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating {count} AI Post{count > 1 ? "s" : ""}...
                  </>
                ) : publishMode === "now" ? (
                  <>
                    <Rocket className="w-4 h-4" />
                    Generate &amp; Preview {count} Post{count > 1 ? "s" : ""} 🚀
                  </>
                ) : (
                  <>
                    <CalendarClock className="w-4 h-4" />
                    Generate &amp; Schedule {count} Post{count > 1 ? "s" : ""} 🗓️
                  </>
                )}
              </button>
            </form>
          </section>

          {/* Right Column — Interactive Content Queue & Live Editor */}
          <section className="lg:col-span-7 space-y-4">
            <div className="glass-panel rounded-2xl p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
              {/* Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "scheduled", "published", "failed"] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilterStatus(tab)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition ${
                        filterStatus === tab
                          ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/35"
                          : "text-slate-400 hover:text-slate-200 bg-white/5 border border-transparent"
                      }`}
                    >
                      {tab}
                    </button>
                  )
                )}
              </div>

              {/* View Toggle */}
              <div className="flex items-center gap-1 bg-slate-900/60 p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setViewMode("cards")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition ${
                    viewMode === "cards"
                      ? "bg-white/12 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Cards
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("timeline")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition ${
                    viewMode === "timeline"
                      ? "bg-white/12 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <ListTree className="w-3.5 h-3.5" />
                  Timeline
                </button>
              </div>
            </div>

            {filteredPosts.length === 0 ? (
              <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6 text-cyan-400" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  No posts in this queue yet
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                  Enter your topic or offer brief in the AI Batch Campaign Studio
                  on the left to generate and schedule multi-platform posts.
                </p>
              </div>
            ) : viewMode === "cards" ? (
              <div className="space-y-4">
                {filteredPosts.map((post) => (
                  <PostCard
                    key={post._id}
                    post={post}
                    onUpdated={(updated) =>
                      setPosts((prev) =>
                        prev.map((p) => (p._id === updated._id ? updated : p))
                      )
                    }
                    onDeleted={(id) =>
                      setPosts((prev) => prev.filter((p) => p._id !== id))
                    }
                    onNotify={notify}
                  />
                ))}
              </div>
            ) : (
              <div className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-gradient-to-b before:from-cyan-400/60 before:via-violet-500/40 before:to-transparent">
                {filteredPosts.map((post) => (
                  <div key={post._id} className="relative">
                    <span className="absolute -left-[19px] top-5 w-3 h-3 rounded-full bg-cyan-400 ring-4 ring-[#070b14]" />
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs text-cyan-300 font-medium">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(post.scheduledAt).toLocaleString()}
                    </div>
                    <PostCard
                      post={post}
                      onUpdated={(updated) =>
                        setPosts((prev) =>
                          prev.map((p) => (p._id === updated._id ? updated : p))
                        )
                      }
                      onDeleted={(id) =>
                        setPosts((prev) => prev.filter((p) => p._id !== id))
                      }
                      onNotify={notify}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Batch Pre-Flight Preview Stage + 10s Auto-Publish Launchpad */}
      <BatchPreviewModal
        open={previewOpen}
        previewPosts={previewPosts}
        mode={publishMode}
        batchTopic={previewTopic}
        accounts={accounts}
        onClose={() => setPreviewOpen(false)}
        onPostsUpdated={(updatedList) => {
          setPosts((prev) => {
            const byId = new Map(updatedList.map((p) => [p._id, p]));
            return prev.map((p) => byId.get(p._id) || p);
          });
          setTopic("");
        }}
        onNotify={notify}
      />

      <BrandKitSettings
        open={brandKitOpen}
        onClose={() => setBrandKitOpen(false)}
        onNotify={notify}
      />

      {/* Meta Token Connect Modal */}
      {tokenModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md glass-panel rounded-3xl p-6 space-y-4 relative">
            <button
              type="button"
              onClick={() => setTokenModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-cyan-400" />
                Connect Meta via Graph API Token
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Paste your Graph API Explorer token to auto-connect your
                Facebook Pages and linked Instagram Business account.
              </p>
            </div>

            <form onSubmit={handleConnectMetaToken} className="space-y-3">
              <textarea
                rows={4}
                required
                value={metaTokenInput}
                onChange={(e) => setMetaTokenInput(e.target.value)}
                placeholder="EAA..."
                className="glass-input w-full rounded-xl p-3 text-xs font-mono resize-y"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTokenModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium bg-white/8 hover:bg-white/14 text-slate-200 border border-white/15 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={connectingToken}
                  className="btn-aurora px-4 py-2 rounded-xl text-xs flex items-center gap-1.5"
                >
                  {connectingToken ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Connecting...
                    </>
                  ) : (
                    "Connect Page & IG"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
