"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Mail, Phone, User } from "lucide-react";
import { useLocale } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { recordRegistrationConsentsAction } from "@/app/actions/auth";
import { OAuthButtons } from "@/features/auth/oauth-buttons";
import { registerSchema, type RegisterInput } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterForm() {
  const router = useRouter();
  const locale = useLocale();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(registerSchema) as any,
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

    // If Supabase auto-confirmed (session present immediately), save phone & CNDP consents and enter /club
    if (data.session) {
      if (values.phone && values.phone.trim().length > 0) {
        await supabase
          .from("profiles")
          .update({ phone: values.phone.trim() })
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
          Check your inbox
        </p>
        <h2 className="font-display text-2xl font-bold text-frog-ink">
          Verify your email to activate your FROG pass.
        </h2>
        <p className="text-sm text-frog-espresso">
          We sent a confirmation link to your email address. Click it to unlock your digital QR pass in Gauthier.
        </p>
        <Button asChild variant="outline" size="default">
          <Link href="/login">Back to Sign In</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="fullName" className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-ink">
          Full Name *
        </Label>
        <div className="relative">
          <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-frog-espresso" />
          <Input
            id="fullName"
            type="text"
            autoComplete="name"
            placeholder="Yassine B."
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
          Email Address *
        </Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-frog-espresso" />
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@casablanca.ma"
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
            Passcode *
          </Label>
          <span className="font-mono text-[10px] text-frog-espresso">Min. 8 characters</span>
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
            aria-label={showPassword ? "Hide passcode" : "Show passcode"}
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
            Mobile Number <span className="font-normal text-frog-espresso">(Optional)</span>
          </Label>
        </div>
        <div className="relative">
          <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-frog-espresso" />
          <Input
            id="phone"
            type="tel"
            autoComplete="tel"
            placeholder="+212 6 00 00 00 00"
            className="border-2 border-frog-ink/30 bg-frog-cream pl-9 focus-visible:border-frog-forest"
            {...register("phone")}
          />
        </div>
        {errors.phone ? (
          <p className="text-xs font-medium text-destructive">{errors.phone.message}</p>
        ) : null}
      </div>

      {/* Separate CNDP Consents (Mandatory Terms + Optional Marketing unchecked by default) */}
      <div className="space-y-2.5 pt-1">
        <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-frog-ink">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-2 border-frog-ink accent-frog-forest"
            {...register("acceptTerms")}
          />
          <span>
            I agree to the FROG Club Privacy Policy (CNDP) and Terms of Membership. *
          </span>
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
          <span>
            Optional: Send me email invites for FROG workshops, vinyl sessions, and seasonal drops.
          </span>
        </label>
      </div>

      {serverError ? (
        <div role="alert" className="rounded-md border-2 border-destructive bg-destructive/10 p-3 text-xs font-medium text-destructive">
          {serverError}
        </div>
      ) : null}

      <Button type="submit" variant="default" size="lg" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Creating your pass..." : "Create My Membership"}
        <ArrowRight className="h-4 w-4" />
      </Button>

      <OAuthButtons nextPath="/club" />
    </form>
  );
}
