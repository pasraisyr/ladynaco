import type { Metadata } from "next";
import AdminDashboard from "@/components/AdminDashboard";
import {
  isAdminAuthenticated,
  isAdminPasswordConfigured,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Dashboard | Lady Naco",
  description: "Senarai pendaftar Lady Naco daripada Google Sheets",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const authenticated = await isAdminAuthenticated();
  const passwordConfigured = isAdminPasswordConfigured();

  return (
    <AdminDashboard
      initialAuthenticated={authenticated}
      passwordConfigured={passwordConfigured}
    />
  );
}
