"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { OAuthButtons } from "@/features/auth/oauth-buttons";
import { loginSchema, type LoginInput } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({ initialError }: { initialError?: string }) {
  const router = useRouter();
  const t = useTranslations("auth.login");
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(initialError ?? null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      setServerError(error.message);
      return;
    }

    router.replace("/club");
    router.refresh();
  }

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="email" className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-ink">
          {t("emailLabel")}
        </Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-frog-espresso" />
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder={t("emailPlaceholder")}
            className="border-2 border-frog-ink/30 bg-frog-cream pl-9 focus-visible:border-frog-forest"
            {...register("email")}
          />
        </div>
        {errors.email ? (
          <p className="text-xs font-medium text-destructive">{errors.email.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="password" className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-ink">
            {t("passwordLabel")}
          </Label>
          <Link
            href="/auth/forgot-password"
            className="font-mono text-[11px] font-medium text-frog-forest underline underline-offset-2 hover:text-frog-ink"
          >
            {t("forgotPassword")}
          </Link>
        </div>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••••••"
            className="border-2 border-frog-ink/30 bg-frog-cream pr-10 focus-visible:border-frog-forest"
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? t("hidePassword") : t("showPassword")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-frog-espresso hover:text-frog-ink"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {errors.password ? (
          <p className="text-xs font-medium text-destructive">{errors.password.message}</p>
        ) : null}
      </div>

      {serverError ? (
        <div role="alert" className="rounded-md border-2 border-destructive bg-destructive/10 p-3 text-xs font-medium text-destructive">
          {serverError}
        </div>
      ) : null}

      <Button type="submit" variant="lime" size="lg" disabled={isSubmitting || !isHydrated} className="w-full">
        {isSubmitting ? t("submitting") : t("submit")}
        <ArrowRight className="h-4 w-4" />
      </Button>

      <OAuthButtons nextPath="/club" />
    </form>
  );
}
