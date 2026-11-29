"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Instant tap feedback for every server-action form: the pressed button dims and shows a spinner
 * the moment it's pressed (and can't be double-tapped), instead of the page feeling frozen
 * while the request travels to the server. Clears itself when the page updates.
 */
export function PendingForms() {
  const path = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    document.querySelectorAll(".is-pending").forEach((el) => el.classList.remove("is-pending"));
  }, [path, search]);

  useEffect(() => {
    function onSubmit(e: SubmitEvent) {
      const form = e.target as HTMLFormElement;
      if (!form?.getAttribute?.("action")?.startsWith("javascript:")) return; // only server-action forms
      const btn = (e.submitter as HTMLElement | null) ?? form.querySelector<HTMLElement>("button:not([type=button])");
      if (!btn) return;
      btn.classList.add("is-pending");
      window.setTimeout(() => btn.classList.remove("is-pending"), 5000);
    }
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);

  return null;
}
