"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ICON_KEYS, Icon } from "@/components/Icons";

async function shrink(file: File, max: number, type: "image/jpeg" | "image/png"): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("x"))), type, 0.85));
}
async function uploadAsset(file: File, max: number, type: "image/jpeg" | "image/png") {
  const blob = await shrink(file, max, type);
  const path = `${crypto.randomUUID()}.${type === "image/png" ? "png" : "jpg"}`;
  const { error } = await createClient().storage.from("site-assets").upload(path, blob, { contentType: type });
  if (error) throw error;
  return path;
}
const linkOk = (l: string) => !l || /^(\/|https:\/\/)/.test(l);
const fileCls = "input mt-1 file:mr-3 file:rounded-lg file:border-0 file:bg-tint file:px-3 file:py-1.5 file:font-semibold file:text-evol";

export function BannerForm() {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr("");
    const f = new FormData(e.currentTarget);
    const link = String(f.get("link") ?? "").trim();
    if (!linkOk(link)) return setErr("Link must start with / (inside the app) or https://");
    setBusy(true);
    try {
      const file = f.get("image") as File;
      const image_path = file?.size ? await uploadAsset(file, 1100, "image/jpeg") : null;
      const { error } = await createClient().from("home_banners").insert({
        placement: f.get("placement"), title: String(f.get("title")).trim(), subtitle: String(f.get("subtitle") ?? "").trim() || null,
        cta_label: String(f.get("cta") ?? "").trim() || null, link: link || null, image_path,
        bg_from: f.get("from"), bg_to: f.get("to"), sort_order: 999,
      });
      if (error) throw error;
      ref.current?.reset(); router.refresh();
    } catch (x) { setErr("Couldn't add it: " + (x as Error).message); }
    setBusy(false);
  }
  return (
    <form ref={ref} onSubmit={submit} className="card grid gap-3 sm:grid-cols-2">
      <p className="font-bold sm:col-span-2">Add a banner</p>
      <label className="text-sm"><span className="font-medium">Show on</span>
        <select name="placement" className="input mt-1"><option value="learn">Learn tab</option><option value="market">Marketplace tab</option></select></label>
      <label className="text-sm"><span className="font-medium">Headline</span><input name="title" required minLength={2} maxLength={60} className="input mt-1" placeholder="Diwali kit sale" /></label>
      <label className="text-sm sm:col-span-2"><span className="font-medium">Small text <span className="text-muted">(optional)</span></span><input name="subtitle" maxLength={120} className="input mt-1" /></label>
      <label className="text-sm"><span className="font-medium">Button text <span className="text-muted">(optional)</span></span><input name="cta" maxLength={24} className="input mt-1" placeholder="Shop now" /></label>
      <label className="text-sm"><span className="font-medium">Opens <span className="text-muted">(optional)</span></span><input name="link" className="input mt-1" placeholder="/market  or  https://…" /></label>
      <label className="text-sm"><span className="font-medium">Colour from</span><input name="from" type="color" defaultValue="#7a1519" className="mt-1 block h-10 w-full rounded-lg border border-line" /></label>
      <label className="text-sm"><span className="font-medium">Colour to</span><input name="to" type="color" defaultValue="#d91f26" className="mt-1 block h-10 w-full rounded-lg border border-line" /></label>
      <label className="text-sm sm:col-span-2"><span className="font-medium">Background photo <span className="text-muted">(optional, replaces the colours)</span></span>
        <input name="image" type="file" accept="image/*" className={fileCls} /></label>
      {err && <p className="text-sm font-medium text-evol sm:col-span-2" role="alert">{err}</p>}
      <div className="sm:col-span-2"><button className="btn btn-sm" disabled={busy}>{busy ? "Adding…" : "Add banner"}</button></div>
    </form>
  );
}

export function TileForm() {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [icon, setIcon] = useState("bolt");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr("");
    const f = new FormData(e.currentTarget);
    const link = String(f.get("link") ?? "").trim();
    if (!linkOk(link)) return setErr("Link must start with / (inside the app) or https://");
    setBusy(true);
    try {
      const file = f.get("image") as File;
      const image_path = file?.size ? await uploadAsset(file, 160, "image/png") : null;
      const emoji = String(f.get("emoji") ?? "").trim() || null;
      const { error } = await createClient().from("home_tiles").insert({
        label: String(f.get("label")).trim(), link: link || null, icon_key: image_path || emoji ? null : icon, emoji: image_path ? null : emoji, image_path, sort_order: 999,
      });
      if (error) throw error;
      ref.current?.reset(); setIcon("bolt"); router.refresh();
    } catch (x) { setErr("Couldn't add it: " + (x as Error).message); }
    setBusy(false);
  }
  return (
    <form ref={ref} onSubmit={submit} className="card grid gap-3 sm:grid-cols-2">
      <p className="font-bold sm:col-span-2">Add an icon to the Learn tab</p>
      <label className="text-sm"><span className="font-medium">Label</span><input name="label" required maxLength={20} className="input mt-1" placeholder="Robots" /></label>
      <label className="text-sm"><span className="font-medium">Opens <span className="text-muted">(optional)</span></span><input name="link" className="input mt-1" placeholder="/market?c=Robots" /></label>
      <div className="sm:col-span-2">
        <span className="text-sm font-medium">Icon</span>
        <div className="mt-1 flex flex-wrap gap-2">
          {ICON_KEYS.map((k) => (
            <button key={k} type="button" onClick={() => setIcon(k)} aria-label={k} aria-pressed={icon === k}
              className={`flex h-10 w-10 items-center justify-center rounded-xl border ${icon === k ? "border-evol bg-tint text-evol" : "border-line bg-white"}`}><Icon name={k} /></button>
          ))}
        </div>
      </div>
      <label className="text-sm"><span className="font-medium">…or an emoji <span className="text-muted">(overrides the icon)</span></span><input name="emoji" maxLength={8} className="input mt-1" placeholder="🤖" /></label>
      <label className="text-sm"><span className="font-medium">…or your own image <span className="text-muted">(overrides both)</span></span>
        <input name="image" type="file" accept="image/*" className={fileCls} /></label>
      {err && <p className="text-sm font-medium text-evol sm:col-span-2" role="alert">{err}</p>}
      <div className="sm:col-span-2"><button className="btn btn-sm" disabled={busy}>{busy ? "Adding…" : "Add icon"}</button></div>
    </form>
  );
}

/** ↑ ↓ / show-hide / delete for one row; `ids` is the current order of its list. */
export function RowActions({ table, id, ids, active, imagePath }: { table: "home_banners" | "home_tiles"; id: string; ids: string[]; active: boolean; imagePath: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const i = ids.indexOf(id);
  async function run(fn: () => PromiseLike<unknown>) { setBusy(true); await fn(); setBusy(false); router.refresh(); }
  const move = (d: -1 | 1) => run(async () => {
    const order = [...ids]; const j = i + d;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    const sb = createClient();
    await Promise.all(order.map((rid, idx) => sb.from(table).update({ sort_order: idx }).eq("id", rid)));
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn-ghost btn-sm" disabled={busy || i <= 0} onClick={() => move(-1)} aria-label="Move up">↑</button>
      <button className="btn-ghost btn-sm" disabled={busy || i === ids.length - 1} onClick={() => move(1)} aria-label="Move down">↓</button>
      <button className="btn-ghost btn-sm" disabled={busy} onClick={() => run(() => createClient().from(table).update({ is_active: !active }).eq("id", id))}>{active ? "Hide" : "Show"}</button>
      <button className="btn-ghost btn-sm text-evol" disabled={busy} onClick={() => {
        if (!confirm("Delete this?")) return;
        run(async () => {
          const sb = createClient();
          await sb.from(table).delete().eq("id", id);
          if (imagePath) await sb.storage.from("site-assets").remove([imagePath]);
        });
      }}>Delete</button>
    </div>
  );
}
