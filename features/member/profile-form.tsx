"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { updateProfileAction } from "@/app/actions/auth";
import { profileUpdateSchema, type ProfileUpdateInput } from "@/lib/auth/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfileForm({
  defaultValues,
}: {
  defaultValues: ProfileUpdateInput;
}) {
  const router = useRouter();
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileUpdateInput>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues,
  });

  async function onSubmit(values: ProfileUpdateInput) {
    setStatusMessage(null);
    const res = await updateProfileAction(values);
    if (!res.ok) {
      setStatusMessage({ type: "error", text: res.error });
      return;
    }
    setStatusMessage({ type: "success", text: "Profile updated." });
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="fullName" className="font-mono text-[11px] font-semibold uppercase tracking-wider">
          Full Name
        </Label>
        <Input
          id="fullName"
          className="border-2 border-frog-ink/30 bg-frog-cream"
          {...register("fullName")}
        />
        {errors.fullName ? (
          <p className="text-xs font-medium text-destructive">{errors.fullName.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="phone" className="font-mono text-[11px] font-semibold uppercase tracking-wider">
          Mobile Number (Optional)
        </Label>
        <Input
          id="phone"
          type="tel"
          placeholder="+212 6 00 00 00 00"
          className="border-2 border-frog-ink/30 bg-frog-cream"
          {...register("phone")}
        />
        {errors.phone ? (
          <p className="text-xs font-medium text-destructive">{errors.phone.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="preferredLocale" className="font-mono text-[11px] font-semibold uppercase tracking-wider">
          Preferred Language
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
        {isSubmitting ? "Saving..." : "Save Changes"}
      </Button>
    </form>
  );
}
