import { redirect } from "next/navigation";
import type { Metadata } from "next";
import StaffClient from "@/components/admin/StaffClient";
import { getAuth } from "@/lib/auth";
import { listStaff } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Staff — Atithi" };

export default async function AdminStaffPage() {
  const auth = await getAuth();
  if (!auth || auth.user.role !== "owner") redirect("/login");
  const users = await listStaff(auth.user.propertyId);
  return <StaffClient users={users} currentUserId={auth.user.id} />;
}
