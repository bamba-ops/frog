"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, Coffee, QrCode, Radio, Shirt, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { FrogLogo } from "@/components/brand/frog-logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { cn } from "@/lib/utils";

export function MemberShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tBrand = useTranslations("brand");
  const tNav = useTranslations("nav");

  const tabs = [
    { href: "/club", label: tNav("memberHome"), icon: Radio },
    { href: "/menu", label: tNav("menu"), icon: Coffee },
    { href: "/club/wallet", label: tNav("wallet"), icon: Wallet },
    { href: "/events", label: tNav("events"), icon: Calendar },
    { href: "/merch", label: tNav("merch"), icon: Shirt },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-frog-cream pb-20 text-frog-ink md:pb-0">
      {/* Top Member Header (Mobile + Desktop) */}
      <header className="sticky top-0 z-40 border-b-2 border-frog-ink bg-frog-cream/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/club" className="flex items-center gap-3">
            <FrogLogo variant="lockup" size="sm" />
          </Link>

          {/* Desktop Club Navigation (>= md) */}
          <nav aria-label="Member Club" className="hidden md:flex md:items-center md:gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border-2 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all",
                    active
                      ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                      : "border-transparent text-frog-ink/80 hover:border-frog-ink/30 hover:bg-frog-paper",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <LocaleSwitcher />
            <Link
              href="/club/card"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md border-2 border-frog-ink bg-frog-forest px-3 py-1.5 font-mono text-xs font-semibold uppercase text-frog-cream shadow-frog-sm hover:bg-frog-forest/95"
            >
              <QrCode className="h-3.5 w-3.5 text-frog-lime" />
              <span className="hidden sm:inline">{tNav("card")}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-4 flex items-center justify-between font-mono text-[11px] uppercase tracking-widest text-frog-espresso">
          <span>{tBrand("location")}</span>
          <span>33⅓ RPM · CLUB DISPATCH</span>
        </div>
        {children}
      </main>

      {/* Fixed 5-Tab Bottom Navigation on Mobile (< md), matching Stitch v2.1 */}
      <nav
        aria-label="Mobile Club Navigation"
        className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-frog-ink bg-frog-paper px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = pathname === tab.href;
            return (
              <li key={tab.href}>
                <Link
                  href={tab.href}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md border-2 px-1 py-1 font-mono text-[10px] font-semibold uppercase transition-all",
                    active
                      ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                      : "border-transparent text-frog-ink/75 hover:text-frog-ink",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate">{tab.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
