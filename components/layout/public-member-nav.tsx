"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Coffee,
  LayoutDashboard,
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

interface UnifiedMemberHeaderProps {
  isStaff?: boolean;
  isAdminOrManager?: boolean;
  logoHref?: string;
}

function useMemberTabs() {
  const tNav = useTranslations("nav");
  return [
    { href: "/club", label: tNav("memberHome"), icon: Radio },
    { href: "/menu", label: tNav("menu"), icon: Coffee },
    { href: "/club/wallet", label: tNav("wallet"), icon: Wallet },
    { href: "/events", label: tNav("events"), icon: Calendar },
    { href: "/merch", label: tNav("merch"), icon: Shirt },
  ] as const;
}

function isTabActive(pathname: string, href: string): boolean {
  if (href === "/club") {
    return pathname === "/club";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function UnifiedMemberHeader({
  isStaff = false,
  isAdminOrManager = false,
  logoHref = "/club",
}: UnifiedMemberHeaderProps) {
  const pathname = usePathname();
  const tBrand = useTranslations("brand");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");
  const tabs = useMemberTabs();

  const hasStaffShortcuts = isStaff || isAdminOrManager;

  return (
    <header className="sticky top-0 z-40 border-b-2 border-frog-ink bg-frog-cream/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
        <Link
          href={logoHref}
          aria-label={tBrand("name")}
          className="flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
        >
          <FrogLogo variant="lockup" size="sm" priority />
        </Link>

        {/* Desktop & Tablet Club Navigation (>= md) */}
        <nav
          aria-label={tNav("myClub")}
          className="hidden md:flex md:items-center md:gap-1 lg:gap-1.5"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = isTabActive(pathname, tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-md border-2 px-2 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest lg:px-2.5 xl:px-3",
                  active
                    ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                    : "border-transparent text-frog-ink/80 hover:border-frog-ink/30 hover:bg-frog-paper",
                )}
              >
                <Icon
                  className="hidden h-3.5 w-3.5 shrink-0 lg:inline-block"
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {isStaff ? (
            <Link
              href="/staff/scan"
              aria-label={tNav("staffDesk")}
              title={tNav("staffDesk")}
              className="hidden min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border-2 border-frog-ink bg-frog-forest px-2.5 py-1.5 font-mono text-xs font-semibold uppercase text-frog-lime shadow-frog-sm transition-colors hover:bg-frog-forest/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest md:inline-flex"
            >
              <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">{tNav("staffShort")}</span>
            </Link>
          ) : null}

          {isAdminOrManager ? (
            <Link
              href="/admin"
              aria-label={tNav("admin")}
              title={tNav("admin")}
              className="hidden min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border-2 border-frog-ink bg-frog-paper px-2.5 py-1.5 font-mono text-xs font-semibold uppercase text-frog-ink shadow-frog-sm transition-colors hover:bg-frog-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest md:inline-flex"
            >
              <LayoutDashboard
                className="h-3.5 w-3.5 shrink-0 text-frog-forest"
                aria-hidden="true"
              />
              <span className="hidden lg:inline">{tNav("adminDesk")}</span>
            </Link>
          ) : null}

          <LocaleSwitcher />

          <Link
            href="/club/card"
            aria-current={pathname === "/club/card" ? "page" : undefined}
            aria-label={tNav("card")}
            title={tNav("card")}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border-2 border-frog-ink px-2.5 py-1.5 font-mono text-xs font-semibold uppercase shadow-frog-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest sm:px-3",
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
              className="min-h-10 whitespace-nowrap px-2.5 xl:px-3"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">{tCommon("signOut")}</span>
            </Button>
          </form>
        </div>
      </div>

      {/* Mobile 1-tap Staff & Admin Shortcut Strip (< md) */}
      {hasStaffShortcuts ? (
        <nav
          aria-label={tNav("staffQuickAccess")}
          className="border-t border-frog-ink/20 bg-frog-forest px-3 py-1.5 text-frog-cream md:hidden"
        >
          <div className="mx-auto flex max-w-md items-center gap-2">
            {isStaff ? (
              <Link
                href="/staff/scan"
                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border-2 border-frog-ink bg-frog-lime px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-frog-ink shadow-frog-sm transition-colors hover:bg-frog-lime/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime"
              >
                <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{tNav("staffDesk")}</span>
              </Link>
            ) : null}
            {isAdminOrManager ? (
              <Link
                href="/admin"
                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border-2 border-frog-cream/35 bg-frog-ink/35 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-frog-cream transition-colors hover:border-frog-lime hover:text-frog-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime"
              >
                <LayoutDashboard
                  className="h-3.5 w-3.5 shrink-0 text-frog-lime"
                  aria-hidden="true"
                />
                <span className="truncate">{tNav("adminDesk")}</span>
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </header>
  );
}

export function UnifiedMemberBottomNav() {
  const pathname = usePathname();
  const tNav = useTranslations("nav");
  const tabs = useMemberTabs();

  return (
    <nav
      aria-label={tNav("myClub")}
      className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-frog-ink bg-frog-paper px-1.5 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = isTabActive(pathname, tab.href);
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
  );
}
