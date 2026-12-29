import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Coffee,
  Coins,
  FileCheck2,
  Receipt,
  Settings,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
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
import { getAdminOverviewSnapshot } from "@/lib/admin/server";
import { formatMad } from "@/lib/format";

export default async function AdminOverviewPage() {
  const [snapshot, rawLocale, t, tCommon] = await Promise.all([
    getAdminOverviewSnapshot(),
    getLocale(),
    getTranslations("admin.overview"),
    getTranslations("admin.common"),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";
  const { kpis, actorRole } = snapshot;

  const roleLabel =
    actorRole === "admin"
      ? tCommon("roleAdmin")
      : actorRole === "manager"
        ? tCommon("roleManager")
        : tCommon("roleBarista");

  const kpiCards = [
    {
      label: t("kpis.totalMembers"),
      value: String(kpis.totalMembers),
      icon: Users,
      accent: "bg-frog-paper",
    },
    {
      label: t("kpis.activeMembers"),
      value: String(kpis.activeMembers),
      icon: UserCheck,
      accent: "bg-frog-paper",
    },
    {
      label: t("kpis.completedSales"),
      value: String(kpis.completedSalesCount),
      icon: Receipt,
      accent: "bg-frog-paper",
    },
    {
      label: t("kpis.netSalesMad"),
      value: formatMad(kpis.netSalesCentimes, { locale }),
      icon: TrendingUp,
      accent: "bg-frog-lime/35",
    },
    {
      label: t("kpis.pointsEarned"),
      value: String(kpis.totalPointsEarned),
      icon: Sparkles,
      accent: "bg-frog-paper",
    },
    {
      label: t("kpis.pointsRedeemed"),
      value: String(kpis.totalPointsRedeemed),
      icon: Coins,
      accent: "bg-frog-paper",
    },
    {
      label: t("kpis.unreconciledSales"),
      value: String(kpis.unreconciledManualSalesCount),
      icon: FileCheck2,
      accent:
        kpis.unreconciledManualSalesCount > 0
          ? "bg-amber-100"
          : "bg-frog-paper",
    },
    {
      label: t("kpis.publishedEvents"),
      value: String(kpis.publishedEventsCount),
      icon: Calendar,
      accent: "bg-frog-paper",
    },
  ];

  const domainLinks = [
    {
      href: "/admin/members",
      title: t("quickLinks.membersTitle"),
      description: t("quickLinks.membersDesc"),
      cta: t("quickLinks.membersCta"),
      icon: Users,
      adminOnly: false,
    },
    {
      href: "/admin/catalog",
      title: t("quickLinks.catalogTitle"),
      description: t("quickLinks.catalogDesc"),
      cta: t("quickLinks.catalogCta"),
      icon: Coffee,
      adminOnly: true,
    },
    {
      href: "/admin/events",
      title: t("quickLinks.eventsTitle"),
      description: t("quickLinks.eventsDesc"),
      cta: t("quickLinks.eventsCta"),
      icon: Calendar,
      adminOnly: false,
    },
    {
      href: "/admin/audit",
      title: t("quickLinks.auditTitle"),
      description: t("quickLinks.auditDesc"),
      cta: t("quickLinks.auditCta"),
      icon: FileCheck2,
      adminOnly: false,
    },
    {
      href: "/admin/settings",
      title: t("quickLinks.settingsTitle"),
      description: t("quickLinks.settingsDesc"),
      cta: t("quickLinks.settingsCta"),
      icon: Settings,
      adminOnly: true,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      {/* Page Header */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-frog-ink pb-5">
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
            {t("eyebrow")}
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-frog-ink sm:text-4xl">
            {t("title")}
          </h1>
          <p className="max-w-2xl text-sm text-frog-espresso">
            {t("subtitle")}
          </p>
        </div>
        <Badge variant="default" className="self-start">
          {t("roleBadge", { role: roleLabel })}
        </Badge>
      </header>

      {/* Mandatory Pre-Production MFA Banner */}
      <section
        aria-label={t("mfaBanner.badge")}
        className="rounded-xl border-2 border-frog-ink bg-frog-forest p-4 text-frog-cream shadow-frog-sm sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-frog-ink bg-frog-lime text-frog-ink">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <Badge variant="lime">{t("mfaBanner.badge")}</Badge>
            <h2 className="font-display text-base font-bold text-frog-cream sm:text-lg">
              {t("mfaBanner.title")}
            </h2>
            <p className="text-sm text-frog-cream/85">{t("mfaBanner.body")}</p>
          </div>
        </div>
      </section>

      {/* 8 Real Ledger-Backed KPIs */}
      <section aria-label={t("title")} className="space-y-3">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card key={kpi.label} className={kpi.accent}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardDescription className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-espresso">
                    {kpi.label}
                  </CardDescription>
                  <Icon
                    className="h-4 w-4 shrink-0 text-frog-forest"
                    aria-hidden="true"
                  />
                </CardHeader>
                <CardContent>
                  <p className="font-display text-2xl font-bold tracking-tight text-frog-ink sm:text-3xl">
                    {kpi.value}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="font-mono text-xs text-frog-espresso">
          {t("kpis.ledgerSourceNote")}
        </p>
      </section>

      {/* Quick Links to the 5 Admin Sub-Domains */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-frog-ink">
            {t("quickLinks.title")}
          </h2>
          <p className="text-sm text-frog-espresso">
            {t("quickLinks.subtitle")}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {domainLinks.map((domain) => {
            const Icon = domain.icon;
            return (
              <Card
                key={domain.href}
                className="flex flex-col justify-between bg-frog-paper"
              >
                <CardHeader className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-md border-2 border-frog-ink bg-frog-sage/45 text-frog-ink">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    {domain.adminOnly ? (
                      <Badge variant="espresso">
                        {t("quickLinks.adminOnlyBadge")}
                      </Badge>
                    ) : null}
                  </div>
                  <CardTitle className="text-base">{domain.title}</CardTitle>
                  <CardDescription className="text-frog-espresso">
                    {domain.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <Button asChild variant="outline" size="sm" className="w-full">
                    <Link href={domain.href}>
                      <span>{domain.cta}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
