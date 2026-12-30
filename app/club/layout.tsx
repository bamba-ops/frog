import { MemberShell } from "@/components/layout/member-shell";
import { requireMember } from "@/lib/auth/session";

export default async function ClubLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { staffRoles } = await requireMember();
  const isStaff = staffRoles.length > 0;
  const isAdminOrManager = staffRoles.some(
    (r) => r.role === "manager" || r.role === "admin",
  );

  return (
    <MemberShell isStaff={isStaff} isAdminOrManager={isAdminOrManager}>
      {children}
    </MemberShell>
  );
}
