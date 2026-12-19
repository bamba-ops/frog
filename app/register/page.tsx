import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Coffee, Disc3, QrCode, Sparkles } from "lucide-react";
import { FrogLogo } from "@/components/brand/frog-logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Badge } from "@/components/ui/badge";
import { RegisterForm } from "@/features/auth/register-form";
import { getCurrentAuthUser } from "@/lib/auth/session";

const PERKS = [
  {
    icon: QrCode,
    title: "Digital QR Pass Ready",
    desc: "Instant rotating QR pass in your browser for fast counter scans in Gauthier.",
  },
  {
    icon: Sparkles,
    title: "1 Point / 10 DH Spent",
    desc: "Earn points on verified paid purchases with automatic centime carry-forward.",
  },
  {
    icon: Disc3,
    title: "Workshops & Vinyl Sessions",
    desc: "Reserve seats for matcha sessions, ceramics, and analog vinyl evenings.",
  },
  {
    icon: Coffee,
    title: "Counter Perks & Merch",
    desc: "Redeem 20 / 40 / 60 points for coffee, food, and FROG merch discounts.",
  },
] as const;

export default async function RegisterPage() {
  const user = await getCurrentAuthUser();
  if (user) {
    redirect("/club");
  }

  return (
    <div className="min-h-screen bg-frog-cream px-4 py-6 text-frog-ink sm:px-6 lg:py-10">
      <div className="mx-auto max-w-5xl">
        {/* Top bar matching Stitch membership_registration_frog_coffee_club_1.png */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-frog-ink hover:text-frog-forest"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to FROG Coffee Club</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Badge variant="outline" className="hidden sm:inline-flex">
              ● CASABLANCA — GAUTHIER
            </Badge>
            <LocaleSwitcher />
          </div>
        </div>

        {/* Split-Screen Registration Card (Stacked on Mobile, 2-Col on Desktop) */}
        <div className="grid overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog-lg lg:grid-cols-[1.15fr_0.85fr]">
          {/* Left Panel: Form */}
          <div className="flex flex-col justify-between p-6 sm:p-8 lg:p-10">
            <div>
              <div className="mb-6 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <FrogLogo variant="stacked" size="sm" priority />
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-frog-forest">
                      Membership Intake
                    </p>
                    <h1 className="font-display text-2xl font-bold leading-tight text-frog-ink sm:text-3xl">
                      Welcome to the Pond.
                    </h1>
                  </div>
                </div>
                <Badge variant="sage" className="hidden sm:inline-flex">
                  GAUTHIER
                </Badge>
              </div>

              <p className="mb-6 text-sm leading-relaxed text-frog-espresso">
                Create your free digital pass. Unlock member rewards, workshop bookings, and Frog Points in Gauthier, Casablanca.
              </p>

              <RegisterForm />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-frog-ink/15 pt-5 text-sm">
              <span className="text-frog-espresso">Already a member?</span>
              <Link
                href="/login"
                className="font-semibold text-frog-forest underline underline-offset-4 hover:text-frog-ink"
              >
                Sign In to Frog Wallet →
              </Link>
            </div>
          </div>

          {/* Right Panel: Forest Green Perks & Privileges */}
          <aside className="flex flex-col justify-between border-t-2 border-frog-ink bg-frog-forest p-6 text-frog-cream sm:p-8 lg:border-l-2 lg:border-t-0 lg:p-10">
            <div className="space-y-6">
              <div>
                <Badge variant="lime">CLUB PASS // GAUTHIER</Badge>
                <h2 className="mt-4 font-display text-3xl font-bold leading-tight">
                  Perks &amp; Privileges
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-frog-cream/80">
                  Not a typical punch card. Specialty coffee, analog warmth, and a creative local community.
                </p>
              </div>

              <div className="space-y-3">
                {PERKS.map((perk) => {
                  const Icon = perk.icon;
                  return (
                    <div
                      key={perk.title}
                      className="flex items-start gap-3 rounded-xl border border-frog-cream/15 bg-frog-ink/30 p-3.5"
                    >
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-frog-ink bg-frog-lime text-frog-ink">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="font-display text-sm font-bold text-frog-cream">
                          {perk.title}
                        </h3>
                        <p className="mt-0.5 text-xs leading-relaxed text-frog-cream/75">
                          {perk.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 border-t border-frog-cream/15 pt-5">
              <p className="font-serif text-base italic text-frog-lime">
                “Low Energy. High Standards.”
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-frog-sage">
                Gauthier, Casablanca, Morocco
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
