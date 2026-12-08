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

const ADMIN_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/members", label: "Members & Loyalty", icon: Users },
  { href: "/admin/events", label: "Events & Check-In", icon: Calendar },
  { href: "/admin/catalog", label: "Menu & Merch", icon: Coffee },
  { href: "/admin/audit", label: "Audit & Reconciliation", icon: FileCheck2 },
  { href: "/admin/settings", label: "Roles & Rules", icon: Settings },
];

function AdminNavList({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Admin Navigation" className="space-y-1.5">
      {ADMIN_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-md border-2 px-3 py-2 text-sm font-semibold transition-all",
              active
                ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                : "border-transparent text-frog-cream/85 hover:border-frog-cream/25 hover:bg-frog-ink/30 hover:text-frog-cream",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-frog-cream text-frog-ink">
      {/* Desktop Fixed Sidebar (>= lg), matching Stitch v2.1_admin_overview */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r-2 border-frog-ink bg-frog-forest p-5 text-frog-cream lg:flex">
        <div className="space-y-6">
          <div className="rounded-md border-2 border-frog-ink bg-frog-cream p-3 text-frog-ink shadow-frog-sm">
            <FrogLogo variant="lockup" size="sm" />
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-widest text-frog-espresso">
              Staff Desk // Gauthier
            </p>
          </div>
          <AdminNavList pathname={pathname} />
        </div>

        <div className="space-y-3 border-t border-frog-cream/20 pt-4">
          <Button asChild variant="lime" size="sm" className="w-full">
            <Link href="/staff/scan">
              <QrCode className="h-4 w-4" />
              Scan Member QR
            </Link>
          </Button>
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-frog-sage">
            <span>Gauthier HQ</span>
            <LocaleSwitcher surface="dark" />
          </div>
        </div>
      </aside>

      {/* Main Content Area + Mobile/Tablet Header (< lg) */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b-2 border-frog-ink bg-frog-paper px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="Open admin navigation">
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-72 border-r-2 border-frog-ink bg-frog-forest p-5 text-frog-cream">
                  <SheetHeader className="mb-6 text-left">
                    <SheetTitle className="rounded-md border-2 border-frog-ink bg-frog-cream p-3">
                      <FrogLogo variant="lockup" size="sm" />
                    </SheetTitle>
                  </SheetHeader>
                  <AdminNavList pathname={pathname} />
                </SheetContent>
              </Sheet>
            </div>
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-frog-espresso">
              Desk / Live Control · Casablanca
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="lg:hidden">
              <LocaleSwitcher />
            </div>
            <Button asChild variant="lime" size="sm">
              <Link href="/staff/scan">
                <QrCode className="h-4 w-4" />
                <span className="hidden sm:inline">Scan Member QR</span>
              </Link>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
