"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Coffee,
  LogOut,
  QrCode,
  Radio,
  Shirt,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { signOutAction } from "@/app/actions/auth";
import { FrogLogo } from "@/components/brand/frog-logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function MemberShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tBrand = useTranslations("brand");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");

  const tabs = [
    { href: "/club", label: tNav("memberHome"), icon: Radio },
    { href: "/menu", label: tNav("menu"), icon: Coffee },
    { href: "/club/wallet", label: tNav("wallet"), icon: Wallet },
    { href: "/events", label: tNav("events"), icon: Calendar },
    { href: "/merch", label: tNav("merch"), icon: Shirt },
  ];

  const isTabActive = (href: string) => {
    if (href === "/club") {
      return pathname === "/club";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-frog-cream pb-24 text-frog-ink md:pb-0">
      {/* Top Member Header (Mobile + Desktop) */}
      <header className="sticky top-0 z-40 border-b-2 border-frog-ink bg-frog-cream/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <Link href="/club" className="flex min-w-0 items-center gap-2.5">
            <FrogLogo variant="lockup" size="sm" priority />
          </Link>

          {/* Desktop Club Navigation (>= md) */}
          <nav aria-label={tNav("myClub")} className="hidden md:flex md:items-center md:gap-1.5 lg:gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = isTabActive(tab.href);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-md border-2 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest",
                    active
                      ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                      : "border-transparent text-frog-ink/80 hover:border-frog-ink/30 hover:bg-frog-paper",
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <LocaleSwitcher />
            <Link
              href="/club/card"
              aria-current={pathname === "/club/card" ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center gap-1.5 rounded-md border-2 border-frog-ink px-2.5 py-1.5 font-mono text-xs font-semibold uppercase shadow-frog-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest sm:px-3",
                pathname === "/club/card"
                  ? "bg-frog-lime text-frog-ink"
                  : "bg-frog-forest text-frog-cream hover:bg-frog-forest/95",
              )}
            >
              <QrCode
                className={cn(
                  "h-4 w-4 shrink-0",
                  pathname === "/club/card" ? "text-frog-ink" : "text-frog-lime",
                )}
                aria-hidden="true"
              />
              <span className="sr-only sm:not-sr-only">{tNav("card")}</span>
            </Link>
            <form action={signOutAction}>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                aria-label={tCommon("signOut")}
                title={tCommon("signOut")}
                className="min-h-10 px-2.5 sm:px-3"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{tCommon("signOut")}</span>
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-frog-ink/15 pb-2.5 font-mono text-[11px] uppercase tracking-widest text-frog-espresso">
          <span className="truncate">{tBrand("location")}</span>
          <span className="shrink-0">{tNav("memberDispatchStrip")}</span>
        </div>
        {children}
      </main>

      {/* Fixed 5-Tab Bottom Navigation on Mobile (< md), matching Stitch v2.1 */}
      <nav
        aria-label={tNav("myClub")}
        className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-frog-ink bg-frog-paper px-1.5 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = isTabActive(tab.href);
            return (
              <li key={tab.href} className="min-w-0">
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md border-2 px-1 py-1 font-mono text-[10px] font-semibold uppercase transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest",
                    active
                      ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                      : "border-transparent text-frog-ink/75 hover:text-frog-ink",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="max-w-full truncate">{tab.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
