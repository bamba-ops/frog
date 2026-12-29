import { getLocale } from "next-intl/server";
import { GovernancePanel } from "@/features/admin/governance-panel";
import { getAdminGovernanceSnapshot } from "@/lib/admin/server";

export default async function AdminSettingsPage() {
  const [snapshot, rawLocale] = await Promise.all([
    getAdminGovernanceSnapshot(),
    getLocale(),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";

  return <GovernancePanel snapshot={snapshot} locale={locale} />;
}
