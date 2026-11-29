"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { ADMIN_BATCH_COOKIE } from "@/lib/admin";

export async function setAdminBatch(id: string) {
  await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  (await cookies()).set(ADMIN_BATCH_COOKIE, id, { path: "/admin", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 90 });
  revalidatePath("/admin", "layout");
}
