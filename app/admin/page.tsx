import { getLocale } from "next-intl/server";
import { AdminOverviewDashboard } from "@/features/admin/admin-overview-dashboard";
import {
  getAdminOverviewRichData,
  getAdminOverviewSnapshot,
} from "@/lib/admin/server";
import { formatCasablancaDate } from "@/lib/format";

export default async function AdminOverviewPage() {
  const [snapshot, richData, rawLocale] = await Promise.all([
    getAdminOverviewSnapshot(),
    getAdminOverviewRichData(),
    getLocale(),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";
  const todayFormatted = formatCasablancaDate(new Date(), locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <AdminOverviewDashboard
      snapshot={snapshot}
      richData={richData}
      locale={locale}
      todayFormatted={todayFormatted}
    />
  );
}
