import { redirect } from "next/navigation";
import type { Metadata } from "next";
import HotelProfileForm from "@/components/admin/HotelProfileForm";
import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hotel info — Atithi" };

export default async function AdminInfoPage() {
  const auth = await getAuth();
  if (!auth || auth.user.role !== "owner") redirect("/login");
  const p = auth.property;

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            Hotel info &amp; facts
          </div>
          <h1 className="page-title">
            What Atithi knows <em>about your hotel.</em>
          </h1>
          <p className="page-sub">
            Atithi answers guests only from this page. It never invents a policy or a price — if a guest asks something that isn&apos;t
            covered here, it raises a front-desk callback instead.
          </p>
        </div>
      </div>

      <section className="card pad-card">
        <div className="card-eyebrow">Profile &amp; facts</div>
        <h2 className="card-title">Edit and save</h2>
        <HotelProfileForm
          property={{
            name: p.name,
            location: p.location,
            phone: p.phone,
            email: p.email,
            wifiNetwork: p.wifiNetwork,
            wifiPassword: p.wifiPassword,
            checkinTime: p.checkinTime,
            checkoutTime: p.checkoutTime,
            facts: p.facts,
          }}
        />
      </section>
    </div>
  );
}
