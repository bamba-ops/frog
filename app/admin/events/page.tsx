import { getLocale } from "next-intl/server";
import { EventsManagerPanel } from "@/features/admin/events-manager-panel";
import { getAdminEventsSnapshot } from "@/lib/admin/server";

export default async function AdminEventsPage() {
  const [snapshot, rawLocale] = await Promise.all([
    getAdminEventsSnapshot(),
    getLocale(),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";

  return (
    <EventsManagerPanel
      events={snapshot.events}
      stores={snapshot.stores}
      isAdmin={snapshot.isAdmin}
      locale={locale}
    />
  );
}
