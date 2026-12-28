import { redirect } from "next/navigation";
import type { Metadata } from "next";
import RoomsClient from "@/components/admin/RoomsClient";
import { getAuth } from "@/lib/auth";
import { listRooms } from "@/lib/repo";
import { getOrigin } from "@/lib/server-origin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rooms & QR — Atithi" };

export default async function AdminRoomsPage() {
  const auth = await getAuth();
  if (!auth || auth.user.role !== "owner") redirect("/login");
  const [rooms, origin] = await Promise.all([listRooms(auth.user.propertyId), getOrigin()]);
  return <RoomsClient slug={auth.property.slug} origin={origin} rooms={rooms} />;
}
