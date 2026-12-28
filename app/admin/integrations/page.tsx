import { redirect } from "next/navigation";
import type { Metadata } from "next";
import IntegrationsClient from "@/components/admin/IntegrationsClient";
import { getAuth } from "@/lib/auth";
import { getOrigin } from "@/lib/server-origin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Integrations — Atithi" };

export default async function AdminIntegrationsPage() {
  const auth = await getAuth();
  if (!auth || auth.user.role !== "owner") redirect("/login");
  const origin = await getOrigin();
  return (
    <IntegrationsClient
      apiKey={auth.property.apiKey}
      webhookUrl={auth.property.webhookUrl}
      origin={origin}
      slug={auth.property.slug}
    />
  );
}
