import { getLocale } from "next-intl/server";
import { AuditReconciliationPanel } from "@/features/admin/audit-reconciliation-panel";
import { getAdminAuditSnapshot } from "@/lib/admin/server";

export default async function AdminAuditPage() {
  const [snapshot, rawLocale] = await Promise.all([
    getAdminAuditSnapshot(),
    getLocale(),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";

  return <AuditReconciliationPanel snapshot={snapshot} locale={locale} />;
}
