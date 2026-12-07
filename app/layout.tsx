import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PostPulse AI — AI Social Media Studio & Multi-Platform Publisher",
  description:
    "Generate, schedule, and auto-publish high-converting social media posts and Reels across Instagram, Facebook, and LinkedIn.",
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    shortcut: "/favicon.ico",
    apple: "/logo-mark.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#070b14] text-slate-50 relative selection:bg-cyan-500/30 selection:text-cyan-100">
        {/* Fixed Midnight Aurora Ambient Mesh */}
        <div className="aurora-orb-cyan" aria-hidden="true" />
        <div className="aurora-orb-violet" aria-hidden="true" />
        <div className="aurora-orb-sky" aria-hidden="true" />
        <div
          className="fixed inset-0 bg-aurora-grid pointer-events-none z-0"
          aria-hidden="true"
        />

        <div className="relative z-10 flex-1 flex flex-col">{children}</div>
      </body>
    </html>
  );
}
