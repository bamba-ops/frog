"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Mail, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { recordRegistrationConsentsAction } from "@/app/actions/auth";
import { MoroccanPhoneInput } from "@/components/ui/moroccan-phone-input";
import { OAuthButtons } from "@/features/auth/oauth-buttons";
import { registerSchema, type RegisterInput } from "@/lib/auth/schemas";
import { normalizeMoroccanPhone } from "@/lib/phone-ma";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterForm() {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("auth.register");
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(registerSchema) as any,
    mode: "onChange",
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      phone: "",
      marketingEmail: false,
    },
  });

  async function onSubmit(values: RegisterInput) {
    setServerError(null);
    const supabase = createClient();

    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/club`,
        data: {
          full_name: values.fullName,
          preferred_locale: locale === "en" ? "en" : "fr",
        },
      },
    });

    if (error) {
      setServerError(error.message);
      return;
    }

    if (data.session) {
      const normalizedPhone = normalizeMoroccanPhone(values.phone);
      if (normalizedPhone) {
        await supabase
          .from("profiles")
          .update({ phone: normalizedPhone })
          .eq("id", data.session.user.id);
      }

      await recordRegistrationConsentsAction({
        acceptTerms: true,
        marketingEmail: values.marketingEmail,
      });

      router.push("/club");
      router.refresh();
      return;
    }

    setConfirmationSent(true);
  }

  if (confirmationSent) {
    return (
      <div className="space-y-4 rounded-xl border-2 border-frog-ink bg-frog-cream p-6 shadow-frog-sm">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-frog-forest">
          {t("checkInboxEyebrow")}
        </p>
        <h2 className="font-display text-2xl font-bold text-frog-ink">
          {t("checkInboxTitle")}
        </h2>
        <p className="text-sm text-frog-espresso">{t("checkInboxBody")}</p>
        <Button asChild variant="outline" size="default">
          <Link href="/login">{t("backToSignIn")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="fullName" className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-ink">
          {t("fullNameLabel")}
        </Label>
        <div className="relative">
          <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-frog-espresso" />
          <Input
            id="fullName"
            type="text"
            autoComplete="name"
            placeholder={t("fullNamePlaceholder")}
            className="border-2 border-frog-ink/30 bg-frog-cream pl-9 focus-visible:border-frog-forest"
            {...register("fullName")}
          />
        </div>
        {errors.fullName ? (
          <p className="text-xs font-medium text-destructive">{errors.fullName.message}</p>
        ) : null}
      </div>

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
          <span className="font-mono text-[10px] text-frog-espresso">{t("passwordHint")}</span>
        </div>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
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

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="phone" className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-ink">
            {t("phoneLabel")}{" "}
            <span className="font-normal text-frog-espresso">{t("phoneOptional")}</span>
          </Label>
          <span className="font-mono text-[10px] text-frog-espresso">{t("phoneHint")}</span>
        </div>
        <Controller
          control={control}
          name="phone"
          render={({ field }) => (
            <MoroccanPhoneInput
              id="phone"
              value={field.value ?? ""}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
              hasError={Boolean(errors.phone)}
            />
          )}
        />
        {errors.phone ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.phone.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2.5 pt-1">
        <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-frog-ink">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-2 border-frog-ink accent-frog-forest"
            {...register("acceptTerms")}
          />
          <span>{t("termsLabel")}</span>
        </label>
        {errors.acceptTerms ? (
          <p className="text-xs font-medium text-destructive">{errors.acceptTerms.message}</p>
        ) : null}

        <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-frog-espresso">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-2 border-frog-ink accent-frog-forest"
            {...register("marketingEmail")}
          />
          <span>{t("marketingLabel")}</span>
        </label>
      </div>

      {serverError ? (
        <div role="alert" className="rounded-md border-2 border-destructive bg-destructive/10 p-3 text-xs font-medium text-destructive">
          {serverError}
        </div>
      ) : null}

      <Button type="submit" variant="default" size="lg" disabled={isSubmitting || !isHydrated} className="w-full">
        {isSubmitting ? t("submitting") : t("submit")}
        <ArrowRight className="h-4 w-4" />
      </Button>

      <OAuthButtons nextPath="/club" />
    </form>
  );
}
