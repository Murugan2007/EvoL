"use client";

import { useState } from "react";

/** Share the course link: native share sheet on phones, WhatsApp link otherwise. Free word-of-mouth marketing. */
export function ShareButton({ title, path, free }: { title: string; path: string; free?: boolean }) {
  const [copied, setCopied] = useState(false);
  const url = () => `${location.origin}${path}`;
  const text = `${free ? "Free" : "Live"} course on Evol: ${title}`;
  async function share() {
    try {
      if (navigator.share) { await navigator.share({ title, text, url: url() }); return; }
    } catch { return; }
    try { await navigator.clipboard.writeText(`${text} ${url()}`); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url()}`)}`, "_blank", "noopener"); }
  }
  return (
    <button type="button" onClick={share} className="flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-bold text-evol shadow">
      {copied ? "Link copied ✓" : "Share ↗"}
    </button>
  );
}
