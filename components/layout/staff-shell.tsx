import Link from "next/link";
import { QrCode, ShieldCheck } from "lucide-react";
import { FrogLogo } from "@/components/brand/frog-logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Badge } from "@/components/ui/badge";

export function StaffShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-frog-cream text-frog-ink">
      <header className="border-b-2 border-frog-ink bg-frog-forest text-frog-cream">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/staff/scan">
              <FrogLogo variant="lockup" surface="dark" size="sm" />
            </Link>
            <Badge variant="lime" className="hidden sm:inline-flex">
              <QrCode className="h-3 w-3" />
              Staff Desk // Gauthier
            </Badge>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 font-mono text-xs text-frog-sage md:inline-flex">
              <ShieldCheck className="h-4 w-4 text-frog-lime" />
              HTTPS Verified Counter
            </span>
            <LocaleSwitcher surface="dark" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
