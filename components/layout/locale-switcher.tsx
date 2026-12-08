"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { setUserLocale } from "@/app/actions/locale";
import { cn } from "@/lib/utils";

export function LocaleSwitcher({ surface = "light" }: { surface?: "light" | "dark" }) {
  const locale = useLocale();
  const t = useTranslations("locale");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleSelect(target: "fr" | "en") {
    if (target === locale) return;
    startTransition(async () => {
      await setUserLocale(target);
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label={t("switchLabel")}
      className={cn(
        "inline-flex items-center rounded-md border-2 p-0.5 font-mono text-xs font-semibold",
        surface === "dark"
          ? "border-frog-cream/30 bg-frog-ink/40 text-frog-cream"
          : "border-frog-ink bg-frog-paper text-frog-ink",
      )}
    >
      {(["fr", "en"] as const).map((code) => {
        const active = locale === code;
        return (
          <button
            key={code}
            type="button"
            disabled={isPending}
            onClick={() => handleSelect(code)}
            className={cn(
              "min-h-7 rounded px-2 py-0.5 uppercase transition-colors",
              active
                ? "bg-frog-lime text-frog-ink"
                : surface === "dark"
                  ? "text-frog-cream/80 hover:text-frog-cream"
                  : "text-frog-ink/70 hover:text-frog-ink",
            )}
          >
            {t(code)}
          </button>
        );
      })}
    </div>
  );
}
