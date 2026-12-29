import { AdminShell } from "@/components/layout/admin-shell";
import { requireStaffRole } from "@/lib/auth/session";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireStaffRole(["manager", "admin"]);
  return <AdminShell>{children}</AdminShell>;
}
