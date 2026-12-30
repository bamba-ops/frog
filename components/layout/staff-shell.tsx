"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Clock,
  LayoutDashboard,
  LogOut,
  QrCode,
  ShieldCheck,
  TicketCheck,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { signOutAction } from "@/app/actions/auth";
import { FrogLogo } from "@/components/brand/frog-logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCasablancaTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function StaffShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const rawLocale = useLocale();
  const locale = rawLocale === "en" ? "en" : "fr";
  const tNav = useTranslations("staff.nav");
  const tCommon = useTranslations("common");
  const [casaClock, setCasaClock] = useState<string | null>(null);

  useEffect(() => {
    const updateClock = () => {
      setCasaClock(formatCasablancaTime(new Date(), locale));
    };
    const initTimer = setTimeout(updateClock, 0);
    const interval = setInterval(updateClock, 30_000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [locale]);

  const navItems = [
    {
      href: "/staff/scan",
      label: tNav("loyaltyScan"),
      icon: QrCode,
    },
    {
      href: "/staff/check-in",
      label: tNav("eventCheckIn"),
      icon: TicketCheck,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-frog-cream text-frog-ink">
      <header className="border-b-2 border-frog-ink bg-frog-forest text-frog-cream">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/staff/scan"
              className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime"
            >
              <FrogLogo variant="lockup" surface="dark" size="sm" />
            </Link>
            <Badge variant="lime" className="hidden xl:inline-flex">
              <QrCode className="h-3 w-3" />
              {tNav("deskBadge")}
            </Badge>
          </div>

          <nav
            aria-label={tNav("ariaLabel")}
            className="hidden items-center gap-2 md:flex"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border-2 px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime",
                    active
                      ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                      : "border-frog-cream/25 text-frog-cream/90 hover:border-frog-lime hover:text-frog-lime",
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/club"
              aria-label={tNav("backToClub")}
              title={tNav("backToClub")}
              className="hidden min-h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-frog-cream/35 bg-frog-ink/35 px-2.5 py-1 font-mono text-xs font-semibold text-frog-cream transition-colors hover:border-frog-lime hover:text-frog-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime md:inline-flex"
            >
              <Wallet className="h-3.5 w-3.5 shrink-0 text-frog-lime" aria-hidden="true" />
              <span className="hidden lg:inline">{tNav("backToClub")}</span>
            </Link>
            <Link
              href="/admin"
              aria-label={tNav("adminDesk")}
              title={tNav("adminDesk")}
              className="hidden min-h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-frog-cream/25 bg-frog-ink/25 px-2.5 py-1 font-mono text-xs font-semibold text-frog-sage transition-colors hover:border-frog-lime hover:text-frog-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime md:inline-flex"
            >
              <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">{tNav("adminDesk")}</span>
            </Link>
            <span className="hidden items-center gap-1.5 rounded-md border border-frog-cream/25 bg-frog-ink/35 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-frog-lime xl:inline-flex">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{casaClock ?? "--:--"}</span>
            </span>
            <span className="hidden items-center gap-1.5 font-mono text-xs text-frog-sage 2xl:inline-flex">
              <ShieldCheck className="h-4 w-4 text-frog-lime" aria-hidden="true" />
              {tNav("httpsVerified")}
            </span>
            <LocaleSwitcher surface="dark" />
            <form action={signOutAction}>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                aria-label={tCommon("signOut")}
                title={tCommon("signOut")}
                className="min-h-9 whitespace-nowrap border-frog-cream/40 bg-frog-ink/35 px-2.5 text-frog-cream shadow-none hover:border-frog-lime hover:bg-frog-ink/60 hover:text-frog-lime sm:px-3"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">{tCommon("signOut")}</span>
              </Button>
            </form>
          </div>
        </div>

        {/* Mobile / Tablet compact navigation bar (< md) */}
        <nav
          aria-label={tNav("ariaLabel")}
          className="space-y-2 border-t border-frog-cream/15 px-4 py-2 md:hidden"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border-2 px-2.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime",
                    active
                      ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                      : "border-frog-cream/25 text-frog-cream/90 hover:border-frog-lime hover:text-frog-lime",
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2">
            <Link
              href="/club"
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-frog-cream/30 bg-frog-ink/35 px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-cream transition-colors hover:border-frog-lime hover:text-frog-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime"
            >
              <Wallet className="h-3.5 w-3.5 shrink-0 text-frog-lime" aria-hidden="true" />
              <span className="truncate">{tNav("backToClub")}</span>
            </Link>
            <Link
              href="/admin"
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-frog-cream/20 bg-frog-ink/25 px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-sage transition-colors hover:border-frog-lime hover:text-frog-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime"
            >
              <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tNav("adminDesk")}</span>
            </Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
