import type { Metadata } from "next";
import AdminDashboard from "@/components/AdminDashboard";
import {
  getAdminSession,
  isAdminPasswordConfigured,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Dashboard | Lady Naco",
  description: "Pengurusan Lady Naco — Admin Utama & Akaun / Semak Duit",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const session = await getAdminSession();
  const passwordConfigured = isAdminPasswordConfigured();

  return (
    <AdminDashboard
      initialSession={session}
      passwordConfigured={passwordConfigured}
    />
  );
}
