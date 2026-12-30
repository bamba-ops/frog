"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Clock,
  Coffee,
  Disc3,
  FileCheck2,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Search,
  Settings,
  Users,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { signOutAction } from "@/app/actions/auth";
import { FrogLogo } from "@/components/brand/frog-logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { formatCasablancaTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type AdminNavKey =
  | "overview"
  | "members"
  | "events"
  | "catalog"
  | "audit"
  | "settings";

const ADMIN_ITEMS: ReadonlyArray<{
  href: string;
  key: AdminNavKey;
  icon: typeof LayoutDashboard;
}> = [
  { href: "/admin", key: "overview", icon: LayoutDashboard },
  { href: "/admin/members", key: "members", icon: Users },
  { href: "/admin/events", key: "events", icon: Calendar },
  { href: "/admin/catalog", key: "catalog", icon: Coffee },
  { href: "/admin/audit", key: "audit", icon: FileCheck2 },
  { href: "/admin/settings", key: "settings", icon: Settings },
];

function AdminNavList({
  pathname,
  tNav,
}: {
  pathname: string;
  tNav: ReturnType<typeof useTranslations<"admin.nav">>;
}) {
  return (
    <nav aria-label={tNav("ariaLabel")} className="space-y-1.5">
      {ADMIN_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-lg border-2 px-3 py-2 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime",
              active
                ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                : "border-transparent text-frog-cream/85 hover:border-frog-cream/25 hover:bg-frog-ink/30 hover:text-frog-cream",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{tNav(item.key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function AdminReturnLinks({
  tNav,
  inSheet = false,
}: {
  tNav: ReturnType<typeof useTranslations<"admin.nav">>;
  inSheet?: boolean;
}) {
  const linkClass =
    "flex min-h-10 items-center gap-3 rounded-lg border border-frog-cream/20 bg-frog-ink/25 px-3 py-2 text-xs font-semibold text-frog-cream/90 transition-colors hover:border-frog-lime hover:bg-frog-ink/50 hover:text-frog-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime";

  const clubLink = (
    <Link href="/club" className={linkClass}>
      <Wallet className="h-4 w-4 shrink-0 text-frog-lime" aria-hidden="true" />
      <span className="truncate">{tNav("backToClub")}</span>
    </Link>
  );

  const siteLink = (
    <Link href="/" className={linkClass}>
      <Home className="h-4 w-4 shrink-0 text-frog-sage" aria-hidden="true" />
      <span className="truncate">{tNav("backToSite")}</span>
    </Link>
  );

  return (
    <div className="space-y-1.5 border-t border-frog-cream/20 pt-3">
      <p className="px-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-sage">
        {tNav("quickLinksLabel")}
      </p>
      {inSheet ? (
        <>
          <SheetClose asChild>{clubLink}</SheetClose>
          <SheetClose asChild>{siteLink}</SheetClose>
        </>
      ) : (
        <>
          {clubLink}
          {siteLink}
        </>
      )}
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const rawLocale = useLocale();
  const locale = rawLocale === "en" ? "en" : "fr";
  const tNav = useTranslations("admin.nav");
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

  return (
    <div className="flex min-h-screen bg-frog-cream text-frog-ink">
      {/* Desktop Fixed Sidebar (>= lg), Stitch v2.1 */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r-2 border-frog-ink bg-frog-forest p-5 text-frog-cream lg:flex">
        <div className="space-y-6">
          <Link
            href="/club"
            aria-label={tNav("backToClub")}
            className="block rounded-xl border-2 border-frog-ink bg-frog-cream p-3 text-frog-ink shadow-frog-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime"
          >
            <FrogLogo variant="lockup" size="sm" />
            <p className="mt-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
              {tNav("staffDeskLabel")}
            </p>
          </Link>
          <AdminNavList pathname={pathname} tNav={tNav} />
        </div>

        <div className="space-y-3 pt-4">
          <AdminReturnLinks tNav={tNav} />

          <div className="space-y-3 border-t border-frog-cream/20 pt-3">
            <div className="rounded-lg border border-frog-cream/20 bg-frog-ink/35 px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-frog-sage">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 truncate font-semibold text-frog-lime">
                  <Disc3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{tNav("hqBadge")}</span>
                </span>
                <span className="shrink-0">33⅓ RPM</span>
              </div>
            </div>

            <Button asChild variant="lime" size="sm" className="min-h-10 w-full">
              <Link href="/staff/scan">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                {tNav("scanMemberQr")}
              </Link>
            </Button>

            <div className="flex items-center justify-between font-mono text-[10px] uppercase text-frog-sage">
              <span>{tCommon("casablancaTz")}</span>
              <LocaleSwitcher surface="dark" />
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area + Topbar */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-paper px-3 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="lg:hidden">
              <Sheet>
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={tNav("openNavAria")}
                  >
                    <Menu className="h-5 w-5" aria-hidden="true" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="left"
                  className="flex w-72 flex-col justify-between overflow-y-auto border-r-2 border-frog-ink bg-frog-forest p-5 text-frog-cream"
                >
                  <div>
                    <SheetHeader className="mb-6 text-left">
                      <SheetTitle asChild>
                        <SheetClose asChild>
                          <Link
                            href="/club"
                            aria-label={tNav("backToClub")}
                            className="block rounded-xl border-2 border-frog-ink bg-frog-cream p-3 text-frog-ink shadow-frog-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime"
                          >
                            <FrogLogo variant="lockup" size="sm" />
                          </Link>
                        </SheetClose>
                      </SheetTitle>
                    </SheetHeader>
                    <AdminNavList pathname={pathname} tNav={tNav} />
                  </div>
                  <div className="space-y-3 pt-4">
                    <AdminReturnLinks tNav={tNav} inSheet />
                    <div className="space-y-3 border-t border-frog-cream/20 pt-3">
                      <SheetClose asChild>
                        <Button asChild variant="lime" size="sm" className="w-full">
                          <Link href="/staff/scan">
                            <QrCode className="h-4 w-4" aria-hidden="true" />
                            {tNav("scanMemberQr")}
                          </Link>
                        </Button>
                      </SheetClose>
                      <div className="flex items-center justify-between font-mono text-[10px] uppercase text-frog-sage">
                        <span>{tNav("hqBadge")}</span>
                        <LocaleSwitcher surface="dark" />
                      </div>
                    </div>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
            <span className="truncate font-mono text-[11px] font-semibold uppercase tracking-widest text-frog-espresso sm:text-xs">
              {tNav("headerStrip")}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <form
              action="/admin/members"
              method="get"
              className="hidden items-center md:flex"
            >
              <label htmlFor="admin-topbar-search" className="sr-only">
                {tNav("searchLabel")}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-frog-espresso"
                  aria-hidden="true"
                />
                <input
                  id="admin-topbar-search"
                  name="q"
                  type="search"
                  aria-label={tNav("searchLabel")}
                  placeholder={tNav("searchPlaceholder")}
                  className="h-9 w-48 rounded-md border-2 border-frog-ink bg-frog-cream pl-8 pr-2.5 font-mono text-xs text-frog-ink placeholder:text-frog-espresso/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest xl:w-60"
                />
              </div>
            </form>

            <span
              title={tNav("clockLabel")}
              aria-label={tNav("clockLabel")}
              className="hidden h-9 items-center gap-1.5 rounded-md border-2 border-frog-ink bg-frog-cream px-2.5 font-mono text-xs font-semibold tabular-nums text-frog-ink xl:inline-flex"
            >
              <Clock className="h-3.5 w-3.5 text-frog-forest" aria-hidden="true" />
              <span>{casaClock ?? "--:--"}</span>
            </span>

            <div className="lg:hidden">
              <LocaleSwitcher />
            </div>

            <Button
              asChild
              variant="outline"
              size="sm"
              className="min-h-9 whitespace-nowrap px-2.5 sm:px-3"
            >
              <Link
                href="/club"
                aria-label={tNav("backToClub")}
                title={tNav("backToClub")}
              >
                <Wallet className="h-4 w-4 shrink-0 text-frog-forest" aria-hidden="true" />
                <span className="hidden md:inline">{tNav("backToClubShort")}</span>
              </Link>
            </Button>

            <Button asChild variant="lime" size="sm" className="whitespace-nowrap">
              <Link href="/staff/scan">
                <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">
                  {tNav("scanMemberQr")}
                </span>
              </Link>
            </Button>

            <form action={signOutAction}>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                aria-label={tCommon("signOut")}
                title={tCommon("signOut")}
                className="min-h-9 whitespace-nowrap px-2.5 sm:px-3"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">{tCommon("signOut")}</span>
              </Button>
            </form>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-3 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
