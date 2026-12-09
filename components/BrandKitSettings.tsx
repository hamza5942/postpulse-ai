"use client";

import { useEffect, useRef, useState } from "react";
import {
  ImagePlus,
  Loader2,
  Palette,
  Save,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { BrandKitFields } from "@/models/BrandKit";

interface BrandKitSettingsProps {
  open: boolean;
  onClose: () => void;
  onNotify: (message: string, type?: "success" | "error") => void;
}

const DEFAULT_BRAND_KIT: BrandKitFields = {
  brandName: "Codex Solutions",
  tagline: "Digital solutions for businesses.",
  website: "codexsolutions.pro",
  industryAndOfferings:
    "Full-stack web development, AI agents, SaaS platforms, and custom business software",
  visualStyle:
    "Sleek modern glassmorphism, crisp dark-slate and electric cyan/indigo accents, clean tech agency aesthetic matching our brand identity",
  brandColors: "#0F172A, #06B6D4, #6366F1",
  copyStyle:
    "Trendy, punchy, modern tech-agency voice—no cringe corporate fluff, strong hooks, clear CTA",
  logoUrl: "",
  logoPosition: "bottom-right",
  logoScale: 0.16,
};

function getBrandKitValues(value: Partial<BrandKitFields>): BrandKitFields {
  return {
    ...DEFAULT_BRAND_KIT,
    ...value,
    logoUrl: value.logoUrl || "",
  };
}

export default function BrandKitSettings({
  open,
  onClose,
  onNotify,
}: BrandKitSettingsProps) {
  const [values, setValues] = useState(DEFAULT_BRAND_KIT);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [localLogoPreview, setLocalLogoPreview] = useState("");
  const [useProvidedLogo, setUseProvidedLogo] = useState(false);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;

    (async () => {
      setLoading(true);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
      setLocalLogoPreview("");
      setLogoFile(null);
      try {
        const response = await apiFetch("/api/brand-kit");
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Failed to load Brand Kit.");
        }

        if (active && data.brandKit) {
          setValues(getBrandKitValues(data.brandKit));
          setUseProvidedLogo(!data.brandKit.logoUrl);
        } else if (active) {
          setValues(DEFAULT_BRAND_KIT);
          setUseProvidedLogo(true);
        }
      } catch (error) {
        if (active) {
          onNotify(
            error instanceof Error ? error.message : "Failed to load Brand Kit.",
            "error"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open, onNotify]);

  if (!open) return null;

  const logoPreview =
    localLogoPreview ||
    (useProvidedLogo ? "/codex-logo.png" : values.logoUrl);
  const colors = values.brandColors.match(/#[0-9a-f]{6}\b/gi) || [];
  const previewBackground = `linear-gradient(135deg, ${colors[0] || "#0F172A"}, ${colors[1] || "#164E63"}, ${colors[2] || "#312E81"})`;

  const updateField = <K extends keyof BrandKitFields>(
    key: K,
    value: BrandKitFields[K]
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);

    try {
      const payload = new FormData();
      payload.append("brandName", values.brandName);
      payload.append("tagline", values.tagline);
      payload.append("website", values.website);
      payload.append("industryAndOfferings", values.industryAndOfferings);
      payload.append("visualStyle", values.visualStyle);
      payload.append("brandColors", values.brandColors);
      payload.append("copyStyle", values.copyStyle);
      payload.append("logoPosition", values.logoPosition);
      payload.append("logoScale", String(values.logoScale));

      if (logoFile) {
        payload.append("logo", logoFile);
      } else if (useProvidedLogo) {
        const providedLogoResponse = await fetch("/codex-logo.png");
        if (!providedLogoResponse.ok) {
          throw new Error("Could not load the supplied Codex logo.");
        }
        const providedLogo = await providedLogoResponse.blob();
        payload.append("logo", providedLogo, "codex-logo.png");
      }

      const response = await apiFetch("/api/brand-kit", {
        method: "PUT",
        body: payload,
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to save Brand Kit.");
      }

      setValues(getBrandKitValues(data.brandKit));
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
      setLocalLogoPreview("");
      setLogoFile(null);
      setUseProvidedLogo(false);
      onNotify("Brand Kit and logo memory saved.", "success");
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : "Failed to save Brand Kit.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogoFile = (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "image/png") {
      onNotify("Please choose a transparent PNG logo.", "error");
      return;
    }
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = URL.createObjectURL(file);
    setLocalLogoPreview(previewUrlRef.current);
    setLogoFile(file);
    setUseProvidedLogo(false);
  };

  const clearSelectedLogo = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setLocalLogoPreview("");
    setLogoFile(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-md sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="brand-kit-title"
        className="glass-panel max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-white/10 bg-slate-950/85 px-5 py-4 backdrop-blur-xl sm:px-7">
          <div>
            <h2
              id="brand-kit-title"
              className="flex items-center gap-2 text-lg font-bold text-white"
            >
              <Palette className="h-5 w-5 text-cyan-300" />
              Brand Kit &amp; Logo Memory
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Save your brand once to guide every generated caption and image.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close Brand Kit settings"
            className="rounded-xl border border-white/10 p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {loading ? (
          <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
            Loading your Brand Kit...
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.25fr_0.75fr]"
          >
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs font-medium text-slate-300">
                  Brand name
                  <input
                    value={values.brandName}
                    onChange={(event) =>
                      updateField("brandName", event.target.value)
                    }
                    placeholder="Codex Solutions"
                    className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </label>
                <label className="space-y-1.5 text-xs font-medium text-slate-300">
                  Website
                  <input
                    value={values.website}
                    onChange={(event) =>
                      updateField("website", event.target.value)
                    }
                    placeholder="codexsolutions.pro"
                    className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </label>
              </div>

              <label className="block space-y-1.5 text-xs font-medium text-slate-300">
                Tagline
                <input
                  value={values.tagline}
                  onChange={(event) => updateField("tagline", event.target.value)}
                  placeholder="Digital solutions for businesses."
                  className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-medium text-slate-300">
                Industry &amp; offerings
                <textarea
                  rows={2}
                  value={values.industryAndOfferings}
                  onChange={(event) =>
                    updateField("industryAndOfferings", event.target.value)
                  }
                  placeholder="What your company builds and who it serves"
                  className="glass-input w-full resize-y rounded-xl p-3 text-sm"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-medium text-slate-300">
                Visual style
                <textarea
                  rows={2}
                  value={values.visualStyle}
                  onChange={(event) =>
                    updateField("visualStyle", event.target.value)
                  }
                  placeholder="Describe the visual identity for generated posts"
                  className="glass-input w-full resize-y rounded-xl p-3 text-sm"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs font-medium text-slate-300">
                  Brand colors
                  <input
                    value={values.brandColors}
                    onChange={(event) =>
                      updateField("brandColors", event.target.value)
                    }
                    placeholder="#0F172A, #06B6D4, #6366F1"
                    className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </label>
                <label className="space-y-1.5 text-xs font-medium text-slate-300">
                  Copy tone
                  <input
                    value={values.copyStyle}
                    onChange={(event) =>
                      updateField("copyStyle", event.target.value)
                    }
                    placeholder="Punchy, modern, no corporate fluff"
                    className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </label>
              </div>
            </div>

            <aside className="space-y-4">
              <div className="glass-card rounded-2xl p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Logo placement preview
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      PNG stays transparent; image output is composited server-side.
                    </p>
                  </div>
                  <ImagePlus className="h-4 w-4 text-cyan-300" />
                </div>

                <div
                  className="relative mx-auto aspect-square w-full max-w-[280px] overflow-hidden rounded-xl border border-white/15 shadow-inner"
                  style={{ background: previewBackground }}
                >
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(255,255,255,0.2),transparent_35%)]" />
                  <div className="absolute left-[12%] top-[20%] h-2 w-[48%] rounded-full bg-white/70" />
                  <div className="absolute left-[12%] top-[27%] h-1.5 w-[34%] rounded-full bg-white/35" />
                  <div className="absolute left-[12%] top-[39%] h-[28%] w-[66%] rounded-xl border border-white/20 bg-white/10" />
                  {logoPreview && values.logoPosition !== "none" && (
                    <img
                      src={logoPreview}
                      alt="Brand logo placement preview"
                      className={`absolute bottom-[4%] max-h-[22%] object-contain ${
                        values.logoPosition === "bottom-left"
                          ? "left-[4%]"
                          : "right-[4%]"
                      }`}
                      style={{
                        width: `${Math.min(40, Math.max(12, values.logoScale * 100))}%`,
                      }}
                    />
                  )}
                  {values.logoPosition === "none" && (
                    <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/40 px-2.5 py-1 text-[10px] text-white/80">
                      Logo overlay is off
                    </span>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {(
                    [
                      ["bottom-right", "Bottom Right"],
                      ["bottom-left", "Bottom Left"],
                      ["none", "Off"],
                    ] as const
                  ).map(([position, label]) => (
                    <button
                      key={position}
                      type="button"
                      onClick={() => updateField("logoPosition", position)}
                      aria-pressed={values.logoPosition === position}
                      className={`rounded-xl border px-3 py-2 text-[11px] font-semibold transition ${
                        values.logoPosition === position
                          ? "border-cyan-300/50 bg-cyan-400/15 text-cyan-100"
                          : "border-white/10 bg-slate-950/35 text-slate-400 hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <label className="mt-4 block text-xs text-slate-300">
                  Logo size: {Math.round(values.logoScale * 100)}%
                  <input
                    type="range"
                    min={0.05}
                    max={0.4}
                    step={0.01}
                    value={values.logoScale}
                    onChange={(event) =>
                      updateField("logoScale", Number(event.target.value))
                    }
                    className="mt-2 w-full accent-cyan-400"
                  />
                </label>
              </div>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-semibold text-slate-200 transition hover:border-cyan-300/40 hover:bg-cyan-400/10">
                <ImagePlus className="h-4 w-4 text-cyan-300" />
                Upload transparent PNG
                <input
                  type="file"
                  accept="image/png"
                  className="sr-only"
                  onChange={(event) => {
                    handleLogoFile(event.currentTarget.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              {logoFile && (
                <p className="truncate text-[11px] text-emerald-300">
                  Selected: {logoFile.name}
                </p>
              )}
              {useProvidedLogo && (
                <button
                  type="button"
                  onClick={() => {
                    clearSelectedLogo();
                    setUseProvidedLogo(false);
                  }}
                  className="text-[11px] text-cyan-300 underline underline-offset-2"
                >
                  {values.logoUrl
                    ? "Keep the currently saved logo"
                    : "Remove provided Codex logo"}
                </button>
              )}
              {!useProvidedLogo && !logoFile && (
                <button
                  type="button"
                  onClick={() => setUseProvidedLogo(true)}
                  className="text-[11px] text-cyan-300 underline underline-offset-2"
                >
                  Use supplied Codex logo
                </button>
              )}
            </aside>

            <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:justify-end lg:col-span-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-aurora inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? "Saving Brand Kit..." : "Save Brand Memory"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
