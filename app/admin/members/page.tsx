import { ShieldCheck, Users } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getAdminMembersSnapshot } from "@/lib/admin/server";
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";

export default async function AdminMembersPage() {
  const [snapshot, rawLocale, t, tCommon] = await Promise.all([
    getAdminMembersSnapshot(),
    getLocale(),
    getTranslations("admin.members"),
    getTranslations("admin.common"),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";
  const { members } = snapshot;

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
        <Badge variant="lime">{t("count", { count: members.length })}</Badge>
      </header>

      <div className="flex items-start gap-2.5 rounded-lg border-2 border-frog-ink bg-frog-paper px-4 py-3 text-xs text-frog-espresso shadow-frog-sm">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-frog-forest"
          aria-hidden="true"
        />
        <p>{t("privacyNotice")}</p>
      </div>

      {members.length === 0 ? (
        <Card className="bg-frog-paper">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-frog-ink bg-frog-sage/45">
              <Users className="h-6 w-6 text-frog-ink" aria-hidden="true" />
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
        <Card className="overflow-hidden bg-frog-paper">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-frog-ink bg-frog-forest text-frog-cream">
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                    {t("columns.memberCode")}
                  </th>
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                    {t("columns.fullName")}
                  </th>
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                    {t("columns.maskedPhone")}
                  </th>
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                    {t("columns.status")}
                  </th>
                  <th className="px-4 py-3 text-right font-mono text-[11px] uppercase tracking-wider">
                    {t("columns.pointsAvailable")}
                  </th>
                  <th className="px-4 py-3 text-right font-mono text-[11px] uppercase tracking-wider">
                    {t("columns.pointsHeld")}
                  </th>
                  <th className="px-4 py-3 text-right font-mono text-[11px] uppercase tracking-wider">
                    {t("columns.spendCarry")}
                  </th>
                  <th className="px-4 py-3 text-right font-mono text-[11px] uppercase tracking-wider">
                    {t("columns.negativeDebt")}
                  </th>
                  <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                    {t("columns.joinedAt")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-frog-ink/20">
                {members.map((member) => (
                  <tr
                    key={member.membershipId}
                    className="transition-colors hover:bg-frog-sage/20"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-frog-forest">
                      {member.memberCode}
                    </td>
                    <td className="px-4 py-3 font-medium text-frog-ink">
                      {member.fullName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-frog-espresso">
                      {member.maskedPhone ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge
                        variant={
                          member.status === "active" ? "lime" : "secondary"
                        }
                      >
                        {member.status === "active"
                          ? tCommon("active")
                          : member.status}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-bold text-frog-ink">
                      {member.pointsAvailable}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-frog-espresso">
                      {member.pointsHeld}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-frog-espresso">
                      {formatMad(member.spendCarryCentimes, { locale })}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono">
                      {member.negativeDebtPoints > 0 ? (
                        <Badge variant="destructive">
                          -{member.negativeDebtPoints}
                        </Badge>
                      ) : (
                        <span className="text-frog-espresso">0</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-frog-espresso">
                      {formatCasablancaDate(member.joinedAt, locale)} ·{" "}
                      {formatCasablancaTime(member.joinedAt, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
