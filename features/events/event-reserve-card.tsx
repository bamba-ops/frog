"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Loader2,
  QrCode,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { reserveEventSpotAction } from "@/app/actions/events";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { PublicMemberSummary } from "@/lib/auth/session";
import { buildSimulatedBookingNotification } from "@/lib/events/notifications";
import type {
  EventErrorCode,
  PublicEventSummary,
  ReserveEventSpotResult,
} from "@/lib/events/server";
import { formatMad } from "@/lib/format";

interface EventReserveCardProps {
  event: PublicEventSummary;
  member: PublicMemberSummary | null;
  locale: "fr" | "en";
}

function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `frog-ev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function EventReserveCard({
  event,
  member,
  locale,
}: EventReserveCardProps) {
  const t = useTranslations("events.reserve");

  const [idempotencyKey] = useState<string>(() => createIdempotencyKey());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [booking, setBooking] = useState<ReserveEventSpotResult | null>(null);

  const eventTitle = locale === "en" ? event.titleEn : event.titleFr;
  const isFree = event.priceCentimes === 0;

  function mapError(code: EventErrorCode): string {
    switch (code) {
      case "unauthorized":
        return t("errors.unauthorized");
      case "conflict":
        return t("errors.conflict");
      case "business_rule":
        return t("errors.businessRule");
      case "not_found":
        return t("errors.notFound");
      case "validation":
        return t("errors.validation");
      default:
        return t("errors.unknown");
    }
  }

  async function handleReserve() {
    if (!member || isSubmitting || event.isFull) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const result = await reserveEventSpotAction({
        eventId: event.id,
        idempotencyKey,
      });

      if (!result.ok) {
        setErrorMessage(mapError(result.error.code));
        return;
      }

      setBooking(result.data);
    } catch {
      setErrorMessage(t("errors.unknown"));
    } finally {
      setIsSubmitting(false);
    }
  }

  const simulatedNotification = useMemo(() => {
    if (!booking || !member) {
      return null;
    }

    return buildSimulatedBookingNotification({
      kind: "confirmation",
      locale,
      eventTitle,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      priceCentimes: event.priceCentimes,
      ticketCode: booking.ticketCode,
      memberCode: member.memberCode || "FROG",
    });
  }, [booking, event, eventTitle, locale, member]);

  // Anonymous visitor state
  if (!member) {
    return (
      <Card className="border-2 border-frog-ink bg-frog-paper shadow-frog">
        <CardHeader className="space-y-2 border-b-2 border-frog-ink bg-frog-cream">
          <CardTitle className="font-display text-xl font-extrabold text-frog-ink">
            {t("guestTitle")}
          </CardTitle>
          <CardDescription className="text-sm text-frog-ink/80">
            {t("guestBody")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 pt-5">
          <Button asChild variant="lime" size="lg" className="w-full">
            <Link href="/register">
              {t("registerCta")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="w-full">
            <Link href="/login">{t("loginCta")}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  // Confirmed digital ticket + simulated confirmation notification
  if (booking) {
    return (
      <div className="space-y-5" aria-live="polite">
        <Card className="overflow-hidden border-2 border-frog-ink bg-frog-paper shadow-frog">
          {/* Ticket Header Strip (v2.1_booking_ticket reference) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-forest px-4 py-3 text-frog-cream">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider">
              <CheckCircle2
                className="h-4 w-4 text-frog-lime"
                aria-hidden="true"
              />
              {t("confirmedBadge")}
            </span>
            <Badge variant="lime" className="font-mono text-[10px] uppercase">
              {booking.idempotentReplay ? t("replayBadge") : t("liveStubBadge")}
            </Badge>
          </div>

          <CardContent className="space-y-5 p-5">
            <div className="space-y-1">
              <p className="font-mono text-[11px] uppercase tracking-wider text-frog-espresso">
                {t("ticketCodeLabel")}
              </p>
              <p className="font-mono text-2xl font-extrabold tracking-wide text-frog-forest">
                {booking.ticketCode}
              </p>
              <p className="text-sm font-semibold text-frog-ink">
                {t("confirmedTitle")}
              </p>
            </div>

            {/* Opaque QR Display (Zero PII) */}
            {booking.qrDataUrl ? (
              <div className="rounded-2xl border-2 border-frog-ink bg-frog-forest p-4 text-center text-frog-cream shadow-frog-sm">
                <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-frog-lime">
                  {t("scanAtEntrance")}
                </p>
                <div className="mx-auto inline-flex rounded-xl border-2 border-frog-ink bg-frog-paper p-3">
                  <Image
                    src={booking.qrDataUrl}
                    alt={t("qrAlt")}
                    width={220}
                    height={220}
                    unoptimized
                    className="h-48 w-48 sm:h-56 sm:w-56"
                  />
                </div>
                <p className="mt-3 inline-flex items-center justify-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-frog-sage">
                  <ShieldCheck className="h-3.5 w-3.5 text-frog-lime" aria-hidden="true" />
                  {t("opaqueQrBadge")}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border-2 border-dashed border-frog-ink/40 bg-frog-cream p-4 text-xs text-frog-ink/85">
                <div className="flex items-start gap-2.5">
                  <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-frog-forest" aria-hidden="true" />
                  <p>{t("replayQrNotice")}</p>
                </div>
              </div>
            )}

            <p className="rounded-lg border border-frog-ink/20 bg-frog-cream px-3 py-2 text-xs text-frog-espresso">
              {t("oneTimeQrHint")}
            </p>

            {/* Simulated Confirmation Notification Preview (Zero External Email) */}
            {simulatedNotification ? (
              <div className="space-y-2.5 rounded-xl border-2 border-frog-ink bg-frog-cream p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-frog-forest">
                    <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("simulatedTitle")}
                  </span>
                  <Badge variant="lime" className="font-mono text-[10px] uppercase">
                    {t("simulatedBadge")}
                  </Badge>
                </div>
                <p className="text-xs font-bold text-frog-ink">
                  {simulatedNotification.subject}
                </p>
                <ul className="space-y-1 text-xs text-frog-ink/85">
                  {simulatedNotification.bodyLines.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
                <p className="pt-1 font-mono text-[10px] text-frog-espresso">
                  {t("simulatedDisclaimer")}
                </p>
              </div>
            ) : null}

            <Button asChild variant="default" size="lg" className="w-full">
              <Link href="/club/bookings">
                <Ticket className="h-4 w-4 text-frog-lime" aria-hidden="true" />
                {t("goToBookings")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Authenticated member ready to book
  return (
    <Card className="overflow-hidden border-2 border-frog-ink bg-frog-paper shadow-frog">
      <CardHeader className="space-y-2 border-b-2 border-frog-ink bg-frog-cream">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="font-display text-xl font-extrabold text-frog-ink">
            {t("cardTitle")}
          </CardTitle>
          {member.memberCode ? (
            <Badge variant="outline" className="font-mono text-[10px] uppercase">
              {t("memberBadge", { code: member.memberCode })}
            </Badge>
          ) : null}
        </div>
        <CardDescription className="text-sm text-frog-ink/80">
          {t("cardSubtitle")}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        <div className="rounded-xl border-2 border-frog-ink/20 bg-frog-cream px-4 py-3 text-sm font-semibold text-frog-ink">
          {isFree
            ? t("freeSummary")
            : t("counterSummary", {
                price: formatMad(event.priceCentimes, { locale }),
              })}
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border-2 border-red-700 bg-red-50 p-3.5 text-sm text-red-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {event.isFull ? (
          <div className="rounded-xl border-2 border-frog-ink/30 bg-frog-cream p-3.5 text-sm text-frog-espresso">
            {t("fullNotice")}
          </div>
        ) : null}

        <Button
          type="button"
          variant="lime"
          size="lg"
          className="w-full"
          disabled={isSubmitting || event.isFull}
          onClick={handleReserve}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {t("reserving")}
            </>
          ) : (
            <>
              <Ticket className="h-4 w-4" aria-hidden="true" />
              {t("reserveCta")}
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
