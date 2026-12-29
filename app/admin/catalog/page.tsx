import { getLocale } from "next-intl/server";
import { CatalogManagerPanel } from "@/features/admin/catalog-manager-panel";
import { getAdminCatalogSnapshot } from "@/lib/catalog/admin";

export default async function AdminCatalogPage() {
  const [snapshot, rawLocale] = await Promise.all([
    getAdminCatalogSnapshot(),
    getLocale(),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";

  return <CatalogManagerPanel snapshot={snapshot} locale={locale} />;
}
