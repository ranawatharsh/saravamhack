import { redirect } from "next/navigation";
import type { Metadata } from "next";
import DeskClient from "@/components/DeskClient";
import { getAuth } from "@/lib/auth";
import { buildDeskSnapshot } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Front desk — Atithi" };

export default async function DeskPage() {
  const auth = await getAuth();
  if (!auth) redirect("/login");
  const snapshot = await buildDeskSnapshot(auth);
  return <DeskClient initial={snapshot} />;
}
