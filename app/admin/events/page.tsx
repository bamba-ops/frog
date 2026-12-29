import Link from "next/link";
import { Calendar, Clock, TicketCheck, Users } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getAdminEventsSnapshot } from "@/lib/admin/server";
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";

export default async function AdminEventsPage() {
  const [snapshot, rawLocale, t, tCommon] = await Promise.all([
    getAdminEventsSnapshot(),
    getLocale(),
    getTranslations("admin.events"),
    getTranslations("admin.common"),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";
  const { events } = snapshot;

  function statusBadgeVariant(status: string) {
    if (status === "published") return "lime" as const;
    if (status === "completed") return "default" as const;
    if (status === "cancelled") return "destructive" as const;
    return "sage" as const;
  }

  function statusLabel(status: string) {
    if (status === "published") return tCommon("published");
    if (status === "completed") return tCommon("completed");
    if (status === "cancelled") return tCommon("cancelled");
    if (status === "draft") return tCommon("draft");
    return status;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-frog-ink pb-5">
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
            {t("eyebrow")}
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-frog-ink">
            {t("title")}
          </h1>
          <p className="max-w-2xl text-sm text-frog-espresso">
            {t("subtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="outline">{t("count", { count: events.length })}</Badge>
          <Button asChild variant="lime" size="sm">
            <Link href="/staff/check-in">
              <TicketCheck className="h-4 w-4" aria-hidden="true" />
              {t("checkInCta")}
            </Link>
          </Button>
        </div>
      </header>

      {events.length === 0 ? (
        <Card className="bg-frog-paper">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-frog-ink bg-frog-sage/45">
              <Calendar className="h-6 w-6 text-frog-ink" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-bold text-frog-ink">
              {t("empty.title")}
            </h2>
            <p className="max-w-md text-sm text-frog-espresso">
              {t("empty.body")}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {events.map((event) => {
            const title = locale === "en" ? event.titleEn : event.titleFr;
            const priceText =
              event.priceCentimes > 0
                ? formatMad(event.priceCentimes, { locale })
                : tCommon("free");

            return (
              <Card key={event.id} className="bg-frog-paper">
                <CardHeader className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant={statusBadgeVariant(event.status)}>
                      {statusLabel(event.status)}
                    </Badge>
                    <span className="font-mono text-xs text-frog-espresso">
                      {t("slugLabel")}: {event.slug}
                    </span>
                  </div>
                  <CardTitle className="text-lg">{title}</CardTitle>
                  <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-frog-espresso">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCasablancaDate(event.startsAt, locale)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCasablancaTime(event.startsAt, locale)} –{" "}
                      {formatCasablancaTime(event.endsAt, locale)}
                    </span>
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 border-t border-frog-ink/15 pt-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-frog-ink">
                      <Users className="h-4 w-4 text-frog-forest" aria-hidden="true" />
                      {t("confirmedOfCapacity", {
                        confirmed: event.confirmedCount,
                        capacity: event.capacity,
                      })}
                    </span>
                    <Badge variant="outline">{priceText}</Badge>
                  </div>

                  <Button asChild variant="outline" size="sm">
                    <Link href="/staff/check-in">
                      <TicketCheck className="h-4 w-4" aria-hidden="true" />
                      {t("checkInCta")}
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
