import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  auth_callback_failed:
    "Authentication could not be completed. Please try signing in again.",
  otp_verification_failed:
    "This verification link is invalid or has expired. Please request a new one.",
  missing_token:
    "Verification details are missing. Please restart the authentication process.",
  access_denied:
    "Access was denied or cancelled before sign-in could complete.",
};

const DEFAULT_AUTH_ERROR_MESSAGE =
  "An authentication error occurred. Please try again.";

async function ErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; error?: string }>;
}) {
  const params = await searchParams;
  const rawCode = params?.code ?? params?.error;
  const message =
    typeof rawCode === "string" && Object.hasOwn(AUTH_ERROR_MESSAGES, rawCode)
      ? AUTH_ERROR_MESSAGES[rawCode]
      : DEFAULT_AUTH_ERROR_MESSAGE;

  return <p className="text-sm text-muted-foreground">{message}</p>;
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; error?: string }>;
}) {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">
                Sorry, something went wrong.
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Suspense
                fallback={
                  <p className="text-sm text-muted-foreground">
                    {DEFAULT_AUTH_ERROR_MESSAGE}
                  </p>
                }
              >
                <ErrorContent searchParams={searchParams} />
              </Suspense>
              <Button asChild variant="outline" className="w-full">
                <Link href="/login">Back to sign in</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
