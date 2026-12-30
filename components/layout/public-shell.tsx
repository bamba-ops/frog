import Link from "next/link";
import { LogOut, Menu, QrCode, User } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { signOutAction } from "@/app/actions/auth";
import { FrogLogo } from "@/components/brand/frog-logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { getOptionalMemberSummary } from "@/lib/auth/session";

export async function PublicShell({ children }: { children: React.ReactNode }) {
  const [tBrand, tNav, tFooter, tCommon, member] = await Promise.all([
    getTranslations("brand"),
    getTranslations("nav"),
    getTranslations("footer"),
    getTranslations("common"),
    getOptionalMemberSummary(),
  ]);

  const navItems = [
    { href: "/#story", label: tNav("story") },
    { href: "/#club", label: tNav("club") },
    { href: "/menu", label: tNav("menu") },
    { href: "/events", label: tNav("events") },
    { href: "/merch", label: tNav("merch") },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-frog-cream text-frog-ink">
      {/* Top Gauthier Analog Dispatch Strip */}
      <div className="border-b-2 border-frog-ink bg-frog-forest px-4 py-1.5 text-frog-cream">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-[0.14em]">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-frog-lime" aria-hidden="true" />
            <span>{tBrand("location")}</span>
          </span>
          <span className="hidden sm:inline text-frog-sage">{tBrand("slogan")}</span>
        </div>
      </div>

      {/* Responsive Public Navbar (Desktop links + Mobile Sheet drawer) */}
      <header className="sticky top-0 z-40 border-b-2 border-frog-ink bg-frog-cream/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label={tBrand("name")} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest rounded-md">
            <FrogLogo variant="lockup" size="sm" priority />
          </Link>

          <nav aria-label="Main" className="hidden md:flex md:items-center md:gap-6">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                className="text-sm font-medium text-frog-ink/85 transition-colors hover:text-frog-forest"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="hidden md:flex md:items-center md:gap-3">
            <LocaleSwitcher />
            {member ? (
              <>
                <Link
                  href="/club"
                  className="inline-flex h-10 items-center gap-2 rounded-md border-2 border-frog-ink bg-frog-paper px-3 text-sm font-semibold text-frog-ink shadow-frog-sm transition-transform hover:-translate-y-0.5 hover:bg-frog-cream"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-frog-ink bg-frog-lime font-mono text-[11px] font-bold text-frog-ink">
                    {member.firstName.charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[110px] truncate">{member.firstName}</span>
                  <span className="rounded border border-frog-ink/25 bg-frog-cream px-1.5 py-0.5 font-mono text-[11px] font-bold text-frog-forest">
                    {member.pointsAvailable} PTS
                  </span>
                </Link>
                <Button asChild variant="default" size="default">
                  <Link href="/club/card">
                    <QrCode className="h-4 w-4 text-frog-lime" />
                    {tNav("card")}
                  </Link>
                </Button>
                <form action={signOutAction}>
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    aria-label={tCommon("signOut")}
                    className="h-10"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>{tCommon("signOut")}</span>
                  </Button>
                </form>
              </>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">{tNav("login")}</Link>
                </Button>
                <Button asChild variant="lime" size="default">
                  <Link href="/register">{tNav("joinClub")} →</Link>
                </Button>
              </>
            )}
          </div>

          {/* Mobile actions & drawer (< md) */}
          <div className="flex items-center gap-2 md:hidden">
            {member ? (
              <>
                <Link
                  href="/club"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border-2 border-frog-ink bg-frog-lime px-2.5 font-mono text-xs font-bold text-frog-ink shadow-frog-sm"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>{member.pointsAvailable} PTS</span>
                </Link>
                <form action={signOutAction}>
                  <Button
                    type="submit"
                    variant="outline"
                    size="icon"
                    aria-label={tCommon("signOut")}
                    title={tCommon("signOut")}
                    className="h-9 w-9"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </form>
              </>
            ) : (
              <Button asChild variant="lime" size="sm">
                <Link href="/register">{tNav("joinClub")}</Link>
              </Button>
            )}
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" aria-label={tNav("openMenu")}>
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[300px] border-l-2 border-frog-ink bg-frog-cream p-6">
                <SheetHeader className="border-b-2 border-frog-ink pb-4 text-left">
                  <SheetTitle>
                    <FrogLogo variant="lockup" size="sm" />
                  </SheetTitle>
                </SheetHeader>
                <div className="mt-6 flex flex-col gap-3">
                  {member ? (
                    <div className="rounded-xl border-2 border-frog-ink bg-frog-lime p-3.5 text-frog-ink shadow-frog-sm">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-display text-base font-bold">
                          {member.fullName}
                        </p>
                        <Badge variant="default" className="shrink-0">
                          {member.pointsAvailable} PTS
                        </Badge>
                      </div>
                      {member.memberCode ? (
                        <p className="mt-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-ink/75">
                          ID: {member.memberCode}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {navItems.map((item) => (
                    <SheetClose asChild key={item.href}>
                      <Link
                        href={item.href}
                        prefetch={false}
                        className="flex min-h-11 items-center rounded-md border-2 border-transparent px-3 font-display text-base font-semibold hover:border-frog-ink hover:bg-frog-paper"
                      >
                        {item.label}
                      </Link>
                    </SheetClose>
                  ))}
                  <div className="my-2 border-t border-frog-ink/20" />
                  <div className="flex items-center justify-between px-1 py-1">
                    <span className="font-mono text-xs uppercase text-frog-espresso">
                      {tBrand("location")}
                    </span>
                    <LocaleSwitcher />
                  </div>
                  {member ? (
                    <>
                      <SheetClose asChild>
                        <Button asChild variant="lime" size="lg" className="mt-2 w-full">
                          <Link href="/club">{tNav("myClub")} →</Link>
                        </Button>
                      </SheetClose>
                      <SheetClose asChild>
                        <Button asChild variant="default" size="lg" className="w-full">
                          <Link href="/club/card">
                            <QrCode className="h-4 w-4 text-frog-lime" />
                            {tNav("card")}
                          </Link>
                        </Button>
                      </SheetClose>
                      <SheetClose asChild>
                        <Button asChild variant="outline" size="default" className="w-full">
                          <Link href="/club/profile">
                            <User className="h-4 w-4" />
                            {tNav("profile")}
                          </Link>
                        </Button>
                      </SheetClose>
                      <form action={signOutAction}>
                        <Button type="submit" variant="ghost" size="sm" className="w-full text-frog-espresso">
                          <LogOut className="h-4 w-4" />
                          {tCommon("signOut")}
                        </Button>
                      </form>
                    </>
                  ) : (
                    <>
                      <SheetClose asChild>
                        <Button asChild variant="outline" size="lg" className="mt-2 w-full">
                          <Link href="/login">{tNav("login")}</Link>
                        </Button>
                      </SheetClose>
                      <SheetClose asChild>
                        <Button asChild variant="lime" size="lg" className="w-full">
                          <Link href="/register">{tNav("joinClub")} →</Link>
                        </Button>
                      </SheetClose>
                    </>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      {/* Editorial Footer (Zero unapproved opening hours or street numbers) */}
      <footer className="border-t-2 border-frog-ink bg-frog-forest text-frog-cream">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
          <div className="space-y-3">
            <FrogLogo variant="lockup" surface="dark" size="md" />
            <p className="max-w-sm text-sm text-frog-cream/80">{tFooter("tagline")}</p>
            <p className="font-mono text-xs uppercase tracking-widest text-frog-lime">
              “{tBrand("slogan")}”
            </p>
          </div>

          <div>
            <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-frog-sage">
              {tFooter("navigation")}
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {navItems.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} prefetch={false} className="text-frog-cream/85 hover:text-frog-lime">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-frog-sage">
              {tFooter("club")}
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {member ? (
                <>
                  <li>
                    <Link href="/club" className="text-frog-cream/85 hover:text-frog-lime">
                      {tNav("myClub")}
                    </Link>
                  </li>
                  <li>
                    <Link href="/club/card" className="text-frog-cream/85 hover:text-frog-lime">
                      {tNav("card")}
                    </Link>
                  </li>
                  <li>
                    <Link href="/club/profile" className="text-frog-cream/85 hover:text-frog-lime">
                      {tNav("profile")}
                    </Link>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Link href="/register" className="text-frog-cream/85 hover:text-frog-lime">
                      {tNav("joinClub")}
                    </Link>
                  </li>
                  <li>
                    <Link href="/login" className="text-frog-cream/85 hover:text-frog-lime">
                      {tNav("login")}
                    </Link>
                  </li>
                </>
              )}
              <li>
                <span className="text-frog-cream/65">{tFooter("legal")}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-frog-cream/15 px-4 py-4">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-xs text-frog-cream/70 sm:flex-row sm:px-6 lg:px-8">
            <span>© {new Date().getFullYear()} {tFooter("rights")}</span>
            <span className="font-mono uppercase tracking-wider">{tBrand("subSlogan")}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
