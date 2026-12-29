import Link from "next/link";
import { ArrowRight, QrCode, ShieldCheck, User, Wallet } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireMember } from "@/lib/auth/session";
import { formatMad } from "@/lib/format";

export default async function ClubHomePage() {
  const [{ profile, membership, loyaltyAccount, staffRoles }, t, locale] = await Promise.all([
    requireMember(),
    getTranslations("club.home"),
    getLocale(),
  ]);
  const firstName = profile.full_name.split(" ")[0] || profile.full_name;
  const isStaff = staffRoles.length > 0;
  const madLocale = locale === "en" ? "en" : "fr";

  return (
    <div className="space-y-6">
      {/* Greeting Header matching Stitch v2.1_member_home.png */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge variant="espresso">RIBBIT. WHATEVER.</Badge>
          <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-frog-ink sm:text-4xl">
            {t("greeting", { firstName })}
          </h1>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/club/profile">
            <User className="h-4 w-4" />
            {t("profileButton")}
          </Link>
        </Button>
      </div>

      {/* Electric-Lime Member Pass Hero Card (live DB balance) */}
      <Link
        href="/club/card"
        className="block rounded-2xl border-2 border-frog-ink bg-frog-lime p-6 text-frog-ink shadow-frog transition-transform hover:-translate-y-0.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-frog-ink/80">
              {t("memberPass", { code: membership.member_code })}
            </p>
            <p className="mt-2 font-display text-2xl font-bold sm:text-3xl">
              {profile.full_name}
            </p>
          </div>
          <div className="rounded-lg border-2 border-frog-ink bg-frog-paper px-3.5 py-2 text-right shadow-frog-sm">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-frog-espresso">
              {t("availablePoints")}
            </p>
            <p className="font-display text-2xl font-bold text-frog-forest">
              {loyaltyAccount.points_available} PTS
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-frog-ink/20 pt-4">
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs font-semibold">
            <span>
              {t("carryLabel", {
                amount: formatMad(loyaltyAccount.spend_carry_centimes, { locale: madLocale }),
              })}
            </span>
            {loyaltyAccount.points_held > 0 ? (
              <Badge variant="default">
                {t("heldBadge", { points: loyaltyAccount.points_held })}
              </Badge>
            ) : null}
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider">
            <QrCode className="h-4 w-4" />
            {t("tapForQr")}
            <ArrowRight className="h-4 w-4" />
          </span>
        </div>
      </Link>

      {/* Quick Actions Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-frog-forest" />
              {t("qrCardTitle")}
            </CardTitle>
            <CardDescription>{t("qrCardDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="default" size="sm" className="w-full">
              <Link href="/club/card">{t("qrCardCta")}</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-frog-forest" />
              {t("walletCardTitle")}
            </CardTitle>
            <CardDescription>{t("walletCardDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Badge variant="sage">
              {t("lifetimeBadge", { points: loyaltyAccount.lifetime_points_earned })}
            </Badge>
            <Button asChild variant="lime" size="sm" className="w-full">
              <Link href="/club/wallet">{t("walletCardCta")}</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-frog-forest" />
              {t("profileCardTitle")}
            </CardTitle>
            <CardDescription>{t("profileCardDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm" className="w-full">
              <Link href="/club/profile">{t("profileCardCta")}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Staff-only notice (rendered strictly from DB staff_roles) */}
      {isStaff ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-frog-ink bg-frog-forest p-5 text-frog-cream shadow-frog-sm">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-6 w-6 text-frog-lime" />
            <div>
              <p className="font-display text-base font-bold">{t("staffActiveTitle")}</p>
              <p className="font-mono text-xs text-frog-sage">
                {t("staffRolesLabel", {
                  roles: staffRoles.map((r) => r.role.toUpperCase()).join(", "),
                })}
              </p>
            </div>
          </div>
          <Button asChild variant="lime" size="sm" className="min-h-10">
            <Link href="/staff/scan">
              <QrCode className="h-4 w-4" />
              {t("staffOpenScanner")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
