"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { updateProfileAction } from "@/app/actions/auth";
import { MoroccanPhoneInput } from "@/components/ui/moroccan-phone-input";
import { profileUpdateSchema, type ProfileUpdateInput } from "@/lib/auth/schemas";
import { formatMoroccanNationalInput } from "@/lib/phone-ma";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfileForm({
  fullName,
  defaultValues,
}: {
  fullName: string;
  defaultValues: ProfileUpdateInput;
}) {
  const router = useRouter();
  const t = useTranslations("club.profile");
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileUpdateInput>({
    resolver: zodResolver(profileUpdateSchema),
    mode: "onChange",
    defaultValues: {
      ...defaultValues,
      phone: formatMoroccanNationalInput(defaultValues.phone ?? ""),
    },
  });

  async function onSubmit(values: ProfileUpdateInput) {
    setStatusMessage(null);
    const res = await updateProfileAction(values);
    if (!res.ok) {
      setStatusMessage({ type: "error", text: res.error });
      return;
    }
    setStatusMessage({ type: "success", text: t("updated") });
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="fullName" className="font-mono text-[11px] font-semibold uppercase tracking-wider">
            {t("fullNameLabel")}
          </Label>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-frog-espresso">
            <Lock className="h-3 w-3" aria-hidden="true" />
            {t("fullNameLockedBadge")}
          </span>
        </div>
        <Input
          id="fullName"
          value={fullName}
          readOnly
          disabled
          aria-readonly="true"
          className="cursor-not-allowed border-2 border-frog-ink/20 bg-frog-cream/60 text-frog-ink/80 opacity-100"
        />
        <p className="text-[11px] text-frog-espresso">{t("fullNameLockedHint")}</p>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="phone" className="font-mono text-[11px] font-semibold uppercase tracking-wider">
            {t("phoneLabel")}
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
          <p role="alert" className="text-xs font-medium text-destructive">{errors.phone.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="preferredLocale" className="font-mono text-[11px] font-semibold uppercase tracking-wider">
          {t("languageLabel")}
        </Label>
        <select
          id="preferredLocale"
          className="flex h-10 w-full rounded-md border-2 border-frog-ink/30 bg-frog-cream px-3 py-2 text-sm text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          {...register("preferredLocale")}
        >
          <option value="fr">Français (FR)</option>
          <option value="en">English (EN)</option>
        </select>
      </div>

      {statusMessage ? (
        <p
          role="status"
          className={`text-xs font-semibold ${
            statusMessage.type === "error" ? "text-destructive" : "text-frog-forest"
          }`}
        >
          {statusMessage.text}
        </p>
      ) : null}

      <Button type="submit" variant="default" disabled={isSubmitting}>
        {isSubmitting ? t("saving") : t("save")}
      </Button>
    </form>
  );
}
