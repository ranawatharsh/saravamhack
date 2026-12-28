import { redirect } from "next/navigation";
import type { Metadata } from "next";
import MenuClient from "@/components/admin/MenuClient";
import { getAuth } from "@/lib/auth";
import { listMenu } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Menu — Atithi" };

export default async function AdminMenuPage() {
  const auth = await getAuth();
  if (!auth || auth.user.role !== "owner") redirect("/login");
  const items = await listMenu(auth.user.propertyId);
  return <MenuClient items={items} />;
}
