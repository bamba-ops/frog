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
  MapPin,
  QrCode,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { reserveEventSpotAction } from "@/app/actions/events";
import {
  AnalogBarcode,
  PerforatedDivider,
  QrViewfinderFrame,
} from "@/components/brand/analog-motifs";
import { FrogLogo } from "@/components/brand/frog-logo";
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
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";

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
  const dateLabel = formatCasablancaDate(event.startsAt, locale);
  const timeRange = `${formatCasablancaTime(event.startsAt, locale)} – ${formatCasablancaTime(event.endsAt, locale)}`;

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

  // Confirmed digital Session Pass ticket (Stitch v2.1 Mockup #3) + simulated confirmation
  if (booking) {
    return (
      <div className="space-y-4" aria-live="polite">
        {/* Top Session Pass Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-frog-espresso">
            {t("ticketHeader")}
          </span>
          <FrogLogo variant="icon" size="sm" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-frog-ink bg-frog-paper px-3.5 py-2.5 shadow-frog-sm">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-frog-ink">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-frog-forest"
              aria-hidden="true"
            />
            {t("confirmedBadge")}
          </span>
          <Badge variant="lime" className="font-mono text-[10px] uppercase">
            {booking.idempotentReplay ? t("replayBadge") : t("liveStubBadge")}
          </Badge>
        </div>

        {/* Perforated Session Pass Ticket */}
        <div className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog-lg">
          {/* Dark Forest Ticket Header */}
          <div className="space-y-3 border-b-2 border-frog-ink bg-frog-forest p-5 text-frog-cream">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="lime" className="font-mono text-[10px] uppercase">
                {t("limitedEntry")}
              </Badge>
              <span className="font-mono text-xs font-bold tracking-wider text-frog-lime">
                #{booking.ticketCode}
              </span>
            </div>

            <h2 className="font-display text-xl font-extrabold leading-tight sm:text-2xl">
              {eventTitle}
            </h2>

            <div className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-frog-cream/25 bg-frog-ink/35 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-frog-cream">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-frog-lime" aria-hidden="true" />
              <span className="truncate">{t("locationPill")}</span>
            </div>
          </div>

          {/* 2-Column Metadata Grid (Date & Time | Attendee) */}
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5">
            <div className="rounded-xl border-2 border-frog-ink/20 bg-frog-cream p-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
                {t("dateTimeLabel")}
              </p>
              <p className="mt-1 font-display text-sm font-bold text-frog-ink">
                {dateLabel}
              </p>
              <p className="font-mono text-xs font-semibold text-frog-espresso">
                {timeRange}
              </p>
            </div>

            <div className="rounded-xl border-2 border-frog-ink/20 bg-frog-cream p-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
                {t("attendeeLabel")}
              </p>
              <p className="mt-1 truncate font-display text-sm font-bold text-frog-ink">
                {member.fullName}
              </p>
              {member.memberCode ? (
                <p className="font-mono text-xs font-semibold text-frog-forest">
                  {member.memberCode}
                </p>
              ) : null}
            </div>
          </div>

          {/* Dark Forest QR Box */}
          <div className="px-4 pb-2 sm:px-5">
            {booking.qrDataUrl ? (
              <div className="rounded-2xl border-2 border-frog-ink bg-frog-forest p-4 text-center text-frog-cream shadow-frog-sm">
                <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-frog-lime">
                  {t("scanAtEntrance")}
                </p>
                <QrViewfinderFrame
                  variant="lime"
                  className="mx-auto max-w-[240px]"
                >
                  <div className="aspect-square w-full max-w-[208px] rounded-xl border-2 border-frog-ink bg-frog-paper p-2.5">
                    <Image
                      src={booking.qrDataUrl}
                      alt={t("qrAlt")}
                      width={220}
                      height={220}
                      unoptimized
                      className="h-full w-full select-none object-contain"
                    />
                  </div>
                </QrViewfinderFrame>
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
          </div>

          {/* Perforated Tear Divider */}
          <PerforatedDivider notchClassName="bg-frog-cream" />

          {/* Deterministic Zero-PII Analog Barcode */}
          <div className="px-5 pb-4">
            <AnalogBarcode
              code={booking.ticketCode}
              subCaption={t("archiveFooter")}
              barHeightClassName="h-9"
            />
          </div>

          {/* Payment Confirmation Row (D007 strict: Pay at Counter or Free Entry) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-frog-ink bg-frog-cream px-5 py-3.5">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
                {t("paymentConfirmationLabel")}
              </p>
              <p className="font-display text-sm font-bold text-frog-ink">
                {isFree ? t("freePayRow") : t("counterPayRow")}
              </p>
            </div>
            <span className="font-display text-lg font-extrabold text-frog-forest tabular-nums">
              {isFree
                ? t("freePayRow")
                : formatMad(event.priceCentimes, { locale })}
            </span>
          </div>
        </div>

        <p className="rounded-lg border border-frog-ink/20 bg-frog-paper px-3 py-2 text-xs text-frog-espresso">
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
