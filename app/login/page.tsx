import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { FrogLogo } from "@/components/brand/frog-logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Badge } from "@/components/ui/badge";
import { LoginForm } from "@/features/auth/login-form";
import { getCurrentAuthUser } from "@/lib/auth/session";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getCurrentAuthUser();
  if (user) {
    redirect("/club");
  }

  const [params, t, tCommon] = await Promise.all([
    searchParams,
    getTranslations("auth.login"),
    getTranslations("common"),
  ]);

  const initialError =
    params.error === "auth_callback_failed" ? t("callbackError") : undefined;

  return (
    <div className="flex min-h-screen flex-col bg-frog-cream px-4 py-6 text-frog-ink sm:px-6 lg:py-10">
      <header className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-frog-ink hover:text-frog-forest"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{tCommon("backToHome")}</span>
        </Link>
        <LocaleSwitcher />
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-8">
        <div className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-6 shadow-frog-lg sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <FrogLogo variant="stacked" size="md" priority />
            <Badge variant="lime" className="mt-4">
              {t("badge")}
            </Badge>
            <h1 className="mt-3 font-display text-2xl font-bold text-frog-ink sm:text-3xl">
              {t("title")}
            </h1>
            <p className="mt-1 text-sm text-frog-espresso">{t("subtitle")}</p>
          </div>

          <LoginForm initialError={initialError} />

          <div className="mt-6 border-t border-frog-ink/15 pt-5 text-center text-sm">
            <span className="text-frog-espresso">{t("newToFrog")} </span>
            <Link
              href="/register"
              className="font-semibold text-frog-forest underline underline-offset-4 hover:text-frog-ink"
            >
              {t("joinLink")}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
