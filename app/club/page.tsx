import Link from "next/link";
import { ArrowRight, QrCode, ShieldCheck, User, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireMember } from "@/lib/auth/session";
import { formatMad } from "@/lib/format";

export default async function ClubHomePage() {
  const { profile, membership, loyaltyAccount, staffRoles } = await requireMember();
  const firstName = profile.full_name.split(" ")[0] || profile.full_name;
  const isStaff = staffRoles.length > 0;

  return (
    <div className="space-y-6">
      {/* Greeting Header matching Stitch v2.1_member_home.png */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge variant="espresso">RIBBIT. WHATEVER.</Badge>
          <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-frog-ink sm:text-4xl">
            Hey {firstName}. Still unbothered?
          </h1>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/club/profile">
            <User className="h-4 w-4" />
            Profile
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
              ● MEMBER PASS · {membership.member_code}
            </p>
            <p className="mt-2 font-display text-2xl font-bold sm:text-3xl">
              {profile.full_name}
            </p>
          </div>
          <div className="rounded-lg border-2 border-frog-ink bg-frog-paper px-3.5 py-2 text-right shadow-frog-sm">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-frog-espresso">
              Available Points
            </p>
            <p className="font-display text-2xl font-bold text-frog-forest">
              {loyaltyAccount.points_available} PTS
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-frog-ink/20 pt-4">
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs font-semibold">
            <span>Carry: {formatMad(loyaltyAccount.spend_carry_centimes)}</span>
            {loyaltyAccount.points_held > 0 ? (
              <Badge variant="default">{loyaltyAccount.points_held} PTS HELD</Badge>
            ) : null}
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider">
            <QrCode className="h-4 w-4" />
            Tap for QR Pass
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
              Digital Member QR
            </CardTitle>
            <CardDescription>
              Show your rotating opaque QR code at the Gauthier counter after payment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="default" size="sm" className="w-full">
              <Link href="/club/card">Open QR Pass →</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-frog-forest" />
              Points &amp; Rewards
            </CardTitle>
            <CardDescription>
              1 pt per 10 DH net spend. Wallet ledger &amp; redemptions activate in Phase 08.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Badge variant="sage">
              Lifetime earned: {loyaltyAccount.lifetime_points_earned} PTS
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-frog-forest" />
              Profile &amp; CNDP Privacy
            </CardTitle>
            <CardDescription>
              Manage your name, phone number, language preference, and consent log.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm" className="w-full">
              <Link href="/club/profile">Manage Profile →</Link>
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
              <p className="font-display text-base font-bold">Staff Role Active</p>
              <p className="font-mono text-xs text-frog-sage">
                Roles: {staffRoles.map((r) => r.role.toUpperCase()).join(", ")}
              </p>
            </div>
          </div>
          <Badge variant="lime">Scanner opens in Phase 09</Badge>
        </div>
      ) : null}
    </div>
  );
}
