"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

type OAuthProvider = "google" | "apple" | "facebook";

const ENABLED_PROVIDERS: Array<{ id: OAuthProvider; label: string }> = [
  ...(process.env.NEXT_PUBLIC_OAUTH_GOOGLE === "true"
    ? [{ id: "google" as const, label: "Google" }]
    : []),
  ...(process.env.NEXT_PUBLIC_OAUTH_APPLE === "true"
    ? [{ id: "apple" as const, label: "Apple" }]
    : []),
  ...(process.env.NEXT_PUBLIC_OAUTH_FACEBOOK === "true"
    ? [{ id: "facebook" as const, label: "Facebook" }]
    : []),
];

export function OAuthButtons({ nextPath = "/club" }: { nextPath?: string }) {
  const t = useTranslations("auth.oauth");
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (ENABLED_PROVIDERS.length === 0) {
    return null;
  }

  async function handleOAuth(provider: OAuthProvider) {
    setError(null);
    setLoadingProvider(provider);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
      if (oauthError) {
        setError(oauthError.message);
        setLoadingProvider(null);
      }
    } catch {
      setError(t("error"));
      setLoadingProvider(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-frog-ink/20" />
        <span className="mx-3 shrink font-mono text-[10px] uppercase tracking-widest text-frog-espresso">
          {t("divider")}
        </span>
        <div className="flex-grow border-t border-frog-ink/20" />
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {ENABLED_PROVIDERS.map((provider) => (
          <Button
            key={provider.id}
            type="button"
            variant="outline"
            size="default"
            disabled={loadingProvider !== null}
            onClick={() => handleOAuth(provider.id)}
            className="w-full"
          >
            {loadingProvider === provider.id ? "..." : provider.label}
          </Button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
