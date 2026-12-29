"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Coffee,
  FileCheck2,
  LayoutDashboard,
  Menu,
  QrCode,
  Settings,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { FrogLogo } from "@/components/brand/frog-logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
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
              "flex min-h-11 items-center gap-3 rounded-md border-2 px-3 py-2 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-lime",
              active
                ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                : "border-transparent text-frog-cream/85 hover:border-frog-cream/25 hover:bg-frog-ink/30 hover:text-frog-cream",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tNav(item.key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tNav = useTranslations("admin.nav");

  return (
    <div className="flex min-h-screen bg-frog-cream text-frog-ink">
      {/* Desktop Fixed Sidebar (>= lg), matching Stitch v2.1_admin_overview */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r-2 border-frog-ink bg-frog-forest p-5 text-frog-cream lg:flex">
        <div className="space-y-6">
          <div className="rounded-md border-2 border-frog-ink bg-frog-cream p-3 text-frog-ink shadow-frog-sm">
            <FrogLogo variant="lockup" size="sm" />
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-widest text-frog-espresso">
              {tNav("staffDeskLabel")}
            </p>
          </div>
          <AdminNavList pathname={pathname} tNav={tNav} />
        </div>

        <div className="space-y-3 border-t border-frog-cream/20 pt-4">
          <Button asChild variant="lime" size="sm" className="w-full">
            <Link href="/staff/scan">
              <QrCode className="h-4 w-4" aria-hidden="true" />
              {tNav("scanMemberQr")}
            </Link>
          </Button>
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-frog-sage">
            <span>{tNav("hqBadge")}</span>
            <LocaleSwitcher surface="dark" />
          </div>
        </div>
      </aside>

      {/* Main Content Area + Mobile/Tablet Header (< lg) */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b-2 border-frog-ink bg-frog-paper px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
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
                  className="w-72 border-r-2 border-frog-ink bg-frog-forest p-5 text-frog-cream"
                >
                  <SheetHeader className="mb-6 text-left">
                    <SheetTitle className="rounded-md border-2 border-frog-ink bg-frog-cream p-3">
                      <FrogLogo variant="lockup" size="sm" />
                    </SheetTitle>
                  </SheetHeader>
                  <AdminNavList pathname={pathname} tNav={tNav} />
                </SheetContent>
              </Sheet>
            </div>
            <span className="truncate font-mono text-xs font-semibold uppercase tracking-widest text-frog-espresso">
              {tNav("headerStrip")}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="lg:hidden">
              <LocaleSwitcher />
            </div>
            <Button asChild variant="lime" size="sm">
              <Link href="/staff/scan">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">
                  {tNav("scanMemberQr")}
                </span>
              </Link>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
