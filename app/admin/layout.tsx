import { redirect } from "next/navigation";
import AdminShell from "@/components/admin/AdminShell";
import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await getAuth();
  if (!auth) redirect("/login");
  if (auth.user.role !== "owner") redirect("/desk");
  return (
    <AdminShell
      property={{ name: auth.property.name, location: auth.property.location, slug: auth.property.slug }}
      user={{ name: auth.user.name, email: auth.user.email, role: auth.user.role }}
    >
      {children}
    </AdminShell>
  );
}
