"use client";

import { useTransition } from "react";
import { setAdminBatch } from "./course-actions";

export function BatchPicker({ batches, currentId }: { batches: { id: string; name: string; course_title: string }[]; currentId: string | null }) {
  const [pending, start] = useTransition();
  if (batches.length < 2) return null;
  return (
    <label className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white px-3 py-2 text-sm">
      <span className="font-semibold">Course:</span>
      <select value={currentId ?? ""} disabled={pending} onChange={(e) => start(() => setAdminBatch(e.target.value))} className="min-w-0 flex-1 rounded-lg bg-transparent py-1 font-medium outline-none">
        {batches.map((b) => <option key={b.id} value={b.id}>{b.course_title} · {b.name}</option>)}
      </select>
      {pending && <span className="text-xs text-muted">Switching…</span>}
    </label>
  );
}
