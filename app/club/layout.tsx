import { MemberShell } from "@/components/layout/member-shell";
import { requireMember } from "@/lib/auth/session";

export default async function ClubLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireMember();
  return <MemberShell>{children}</MemberShell>;
}
