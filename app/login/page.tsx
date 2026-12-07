"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  Loader2,
  Mail,
  Sparkles,
} from "lucide-react";
import { apiFetch, setStoredToken, withEmbedParam } from "@/lib/api";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEmbed = searchParams.get("embed") === "true";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch("/api/me");
        if (res.ok && active) {
          router.replace(withEmbedParam("/", isEmbed));
          return;
        }
      } catch {
        // Not logged in
      } finally {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [router, isEmbed]);

  const fillDemoAdmin = () => {
    setEmail("cds@gmail.com");
    setPassword("cds@12345678");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error || "Invalid credentials.");
        setLoading(false);
        return;
      }

      if (data.token) {
        setStoredToken(data.token);
      }

      const meRes = await apiFetch("/api/me");
      if (!meRes.ok) {
        setError("Session verification failed. Please try again.");
        setLoading(false);
        return;
      }

      router.push(withEmbedParam("/", isEmbed));
    } catch {
      setError("Network error while signing in. Please try again.");
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-panel rounded-3xl px-8 py-6 flex items-center gap-3 text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
          <span className="text-sm font-medium">
            Verifying PostPulse AI session...
          </span>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md glass-panel rounded-3xl p-7 sm:p-9 relative overflow-hidden">
        {/* Top subtle glow line */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />

        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-7">
          <img
            src="/logo.png"
            alt="PostPulse AI — AI Social Media Hub"
            className="h-12 object-contain mb-3"
          />
          <p className="text-xs sm:text-sm text-slate-400">
            Sign in to your AI Social Media Studio &amp; Publisher
          </p>
          {isEmbed && (
            <span className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
              <Sparkles className="w-3 h-3" />
              Codex CRM Embed Mode
            </span>
          )}
        </div>

        {/* Inline Error Toast */}
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 px-3.5 py-3 text-xs sm:text-sm text-rose-200"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cds@gmail.com"
                autoComplete="email"
                className="glass-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                autoComplete="current-password"
                className="glass-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={fillDemoAdmin}
            className="w-full text-xs text-cyan-300/90 hover:text-cyan-200 bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-400/20 rounded-xl py-2 px-3 transition flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Fill Demo Admin (cds@gmail.com)
          </button>

          <button
            type="submit"
            disabled={loading}
            className="btn-aurora w-full rounded-xl py-3 px-4 text-sm flex items-center justify-center gap-2 mt-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Signing In...
              </>
            ) : (
              <>
                Sign In to Studio
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
