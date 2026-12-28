import { redirect } from "next/navigation";
import type { Metadata } from "next";
import OnboardingClient from "@/components/admin/OnboardingClient";
import { getAuth } from "@/lib/auth";
import { listMenu, listRooms, listStaff } from "@/lib/repo";
import { getOrigin } from "@/lib/server-origin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Set up your hotel — Atithi" };

export default async function OnboardingPage() {
  const auth = await getAuth();
  if (!auth) redirect("/login");
  if (auth.user.role !== "owner") redirect("/desk");
  const propertyId = auth.user.propertyId;
  const [rooms, staff, menu, origin] = await Promise.all([listRooms(propertyId), listStaff(propertyId), listMenu(propertyId), getOrigin()]);
  return (
    <OnboardingClient
      property={auth.property}
      rooms={rooms}
      staff={staff}
      menuCount={menu.length}
      origin={origin}
      currentUserId={auth.user.id}
    />
  );
}
