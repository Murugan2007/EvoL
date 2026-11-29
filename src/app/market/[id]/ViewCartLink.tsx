"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart";

export function ViewCartLink() {
  const { count } = useCart();
  if (count === 0) return null;
  return <Link href="/cart" className="btn h-12">View cart ({count})</Link>;
}
