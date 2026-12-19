import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, LogOut, ShieldCheck } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileForm } from "@/features/member/profile-form";
import { requireMember } from "@/lib/auth/session";
import { formatCasablancaDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

async function ConsentHistoryList({ userId }: { userId: string }) {
  const supabase = await createClient();
  const { data: consents } = await supabase
    .from("consents")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(10);

  if (!consents || consents.length === 0) {
    return <p className="text-sm text-frog-espresso">No consent events logged yet.</p>;
  }

  return (
    <ul className="space-y-2 text-sm">
      {consents.map((c) => (
        <li
          key={c.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-frog-ink/20 bg-frog-cream/70 px-3 py-2"
        >
          <div>
            <span className="font-mono text-xs font-semibold uppercase text-frog-ink">
              {c.consent_type}
            </span>
            <span className="ml-2 font-mono text-[11px] text-frog-espresso">
              ({c.policy_version})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={c.granted ? "lime" : "secondary"}>
              {c.granted ? "Granted" : "Declined"}
            </Badge>
            <span className="font-mono text-[11px] text-frog-espresso">
              {formatCasablancaDate(c.created_at)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function MemberProfilePage() {
  const { userId, email, profile, membership } = await requireMember();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/club"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-frog-ink hover:text-frog-forest"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Club Home
        </Link>

        <form action={signOutAction}>
          <Button type="submit" variant="outline" size="sm">
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </form>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Member Profile</CardTitle>
            <Badge variant="lime">{membership.member_code}</Badge>
          </div>
          <CardDescription>
            Signed in as <span className="font-mono text-frog-ink">{email}</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm
            defaultValues={{
              fullName: profile.full_name,
              phone: profile.phone ?? "",
              preferredLocale: profile.preferred_locale === "en" ? "en" : "fr",
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-frog-forest" />
            CNDP Consent History
          </CardTitle>
          <CardDescription>
            Append-only record of your privacy and marketing preferences.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={
              <div className="space-y-2">
                <Skeleton className="h-10 w-full rounded-lg bg-frog-sage/30" />
                <Skeleton className="h-10 w-full rounded-lg bg-frog-sage/25" />
              </div>
            }
          >
            <ConsentHistoryList userId={userId} />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
