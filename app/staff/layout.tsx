import { StaffShell } from "@/components/layout/staff-shell";
import { requireStaffRole } from "@/lib/auth/session";

export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireStaffRole(["barista", "manager", "admin"]);
  return <StaffShell>{children}</StaffShell>;
}
