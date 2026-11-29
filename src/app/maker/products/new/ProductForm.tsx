"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CATEGORIES } from "@/lib/shop";

export function ProductForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr("");
    const f = new FormData(e.currentTarget);
    const file = f.get("image") as File;
    if (file?.size) {
      if (file.size > 20 * 1024 * 1024) return setErr("That photo is too large (max 20 MB).");
      if (!file.type.startsWith("image/")) return setErr("Please choose a photo.");
    }
    setBusy(true);
    const supabase = createClient();
    let image_path: string | null = null;
    if (file?.size) {
      // shrink phone photos to ~1000px JPEG (about 100 KB) so the marketplace loads fast
      let blob: Blob;
      try {
        const bmp = await createImageBitmap(file);
        const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
        blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("x"))), "image/jpeg", 0.82));
      } catch { setBusy(false); return setErr("Couldn't read that photo. Try a JPG or PNG."); }
      image_path = `${userId}/${crypto.randomUUID()}.jpg`;
      const up = await supabase.storage.from("product-images").upload(image_path, blob, { contentType: "image/jpeg" });
      if (up.error) { setBusy(false); return setErr("Couldn't upload the image. Try again."); }
    }
    const { error } = await supabase.from("products").insert({
      maker_id: userId,
      title: String(f.get("title")).trim(),
      description: String(f.get("description")).trim(),
      category: String(f.get("category")),
      price_inr: Math.round(Number(f.get("price"))),
      stock: Math.max(0, Math.round(Number(f.get("stock")))),
      image_path,
    });
    if (error) { setBusy(false); return setErr("Check the details: title 3+ chars, description 10+ chars, price ₹1–₹5,00,000."); }
    router.push("/maker");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-4">
      <div><label className="label" htmlFor="title">Title</label><input id="title" name="title" className="input" required minLength={3} maxLength={80} /></div>
      <div><label className="label" htmlFor="description">Description</label><textarea id="description" name="description" className="input min-h-28" required minLength={10} maxLength={1000} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="price">Price (₹)</label><input id="price" name="price" type="number" min={1} className="input" required /></div>
        <div><label className="label" htmlFor="stock">Stock</label><input id="stock" name="stock" type="number" min={0} defaultValue={1} className="input" required /></div>
      </div>
      <div><label className="label" htmlFor="category">Category</label>
        <select id="category" name="category" className="input">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
      <div><label className="label" htmlFor="image">Photo <span className="text-muted">(any phone photo; we shrink it)</span></label>
        <input id="image" name="image" type="file" accept="image/*" className="input file:mr-3 file:rounded-lg file:border-0 file:bg-tint file:px-3 file:py-1.5 file:font-semibold file:text-evol" /></div>
      {err && <p className="text-sm font-medium text-evol" role="alert">{err}</p>}
      <button className="btn w-full" disabled={busy}>{busy ? "Submitting…" : "Submit for review"}</button>
    </form>
  );
}
