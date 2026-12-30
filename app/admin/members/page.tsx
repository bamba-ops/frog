import { getLocale } from "next-intl/server";
import { AdminMembersDesk } from "@/features/admin/admin-members-desk";
import {
  getAdminMembersDeskExtras,
  getAdminMembersSnapshot,
} from "@/lib/admin/server";

interface AdminMembersPageProps {
  searchParams?: Promise<{ q?: string | string[] }>;
}

export default async function AdminMembersPage({
  searchParams,
}: AdminMembersPageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const rawQuery = resolvedParams.q;
  const initialQuery = (
    Array.isArray(rawQuery) ? rawQuery[0] ?? "" : rawQuery ?? ""
  ).trim();

  const [snapshot, rawLocale] = await Promise.all([
    getAdminMembersSnapshot(
      undefined,
      initialQuery ? { query: initialQuery } : undefined,
    ),
    getLocale(),
  ]);

  const firstMembershipId = snapshot.members[0]?.membershipId ?? null;
  const extras = await getAdminMembersDeskExtras(firstMembershipId);
  const locale = rawLocale === "en" ? "en" : "fr";

  return (
    <AdminMembersDesk
      snapshot={snapshot}
      extras={extras}
      locale={locale}
      initialQuery={initialQuery}
    />
  );
}
