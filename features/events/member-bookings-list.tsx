"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MapPin,
  QrCode,
  Ticket,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { cancelEventReservationAction } from "@/app/actions/events";
import {
  AnalogBarcode,
  PerforatedDivider,
  QrViewfinderFrame,
} from "@/components/brand/analog-motifs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { buildSimulatedBookingNotification } from "@/lib/events/notifications";
import type {
  EventErrorCode,
  MemberEventBookingSnapshot,
} from "@/lib/events/server";
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";

interface MemberBookingsListProps {
  initialBookings: MemberEventBookingSnapshot[];
  memberCode: string;
  memberName?: string;
  locale: "fr" | "en";
}

export function MemberBookingsList({
  initialBookings,
  memberCode,
  memberName,
  locale,
}: MemberBookingsListProps) {
  const t = useTranslations("club.bookings");
  const router = useRouter();

  const [bookings, setBookings] =
    useState<MemberEventBookingSnapshot[]>(initialBookings);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [expandedReminderIds, setExpandedReminderIds] = useState<number[]>([]);
  const [expandedPassIds, setExpandedPassIds] = useState<number[]>(() => {
    const firstActive = initialBookings.find(
      (item) => item.status === "confirmed" && item.ticket !== null,
    );
    return firstActive ? [firstActive.reservationId] : [];
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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

  function toggleReminder(reservationId: number) {
    setExpandedReminderIds((prev) =>
      prev.includes(reservationId)
        ? prev.filter((id) => id !== reservationId)
        : [...prev, reservationId],
    );
  }

  function toggleSessionPass(reservationId: number) {
    setExpandedPassIds((prev) =>
      prev.includes(reservationId)
        ? prev.filter((id) => id !== reservationId)
        : [...prev, reservationId],
    );
  }

  async function handleCancel(reservationId: number) {
    if (cancellingId !== null) {
      return;
    }

    setCancellingId(reservationId);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const result = await cancelEventReservationAction({ reservationId });
      if (!result.ok) {
        setErrorMessage(mapError(result.error.code));
        return;
      }

      const cancelledAt = new Date().toISOString();
      setBookings((prev) =>
        prev.map((item) =>
          item.reservationId === reservationId
            ? { ...item, status: result.data.status, cancelledAt }
            : item,
        ),
      );
      setExpandedPassIds((prev) => prev.filter((id) => id !== reservationId));
      setSuccessMessage(t("cancelledSuccess"));
      router.refresh();
    } catch {
      setErrorMessage(t("errors.unknown"));
    } finally {
      setCancellingId(null);
    }
  }

  function renderStatusBadge(status: string) {
    if (status === "attended") {
      return (
        <Badge variant="default" className="font-mono text-[11px] uppercase">
          <CheckCircle2 className="h-3 w-3 text-frog-lime" aria-hidden="true" />
          {t("statuses.attended")}
        </Badge>
      );
    }
    if (status === "cancelled") {
      return (
        <Badge variant="destructive" className="font-mono text-[11px] uppercase">
          <XCircle className="h-3 w-3" aria-hidden="true" />
          {t("statuses.cancelled")}
        </Badge>
      );
    }
    return (
      <Badge variant="lime" className="font-mono text-[11px] uppercase">
        <Ticket className="h-3 w-3" aria-hidden="true" />
        {t("statuses.confirmed")}
      </Badge>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-frog-espresso">
            {t("eyebrow")}
          </p>
          <h1 className="font-display text-2xl font-extrabold text-frog-ink sm:text-3xl">
            {t("title")}
          </h1>
          <p className="max-w-2xl text-sm text-frog-ink/80">{t("subtitle")}</p>
        </div>

        <Button asChild variant="outline" size="default" className="shrink-0">
          <Link href="/events">
            {t("browseEventsCta")}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {/* One-time QR security notice */}
      <div className="flex items-start gap-3 rounded-xl border-2 border-frog-ink bg-frog-paper p-4 shadow-frog-sm">
        <Info
          className="mt-0.5 h-5 w-5 shrink-0 text-frog-forest"
          aria-hidden="true"
        />
        <div className="space-y-1 text-xs sm:text-sm">
          <p className="font-bold text-frog-ink">{t("qrOneTimeNoticeTitle")}</p>
          <p className="text-frog-ink/80">{t("qrOneTimeNoticeBody")}</p>
        </div>
      </div>

      {/* Feedback alerts */}
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border-2 border-red-700 bg-red-50 p-4 text-sm text-red-900"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border-2 border-frog-ink bg-frog-lime/40 p-4 text-sm font-medium text-frog-ink"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-frog-forest"
            aria-hidden="true"
          />
          <span>{successMessage}</span>
        </div>
      ) : null}

      {/* Bookings List or Empty State */}
      {bookings.length === 0 ? (
        <Card className="border-2 border-frog-ink bg-frog-paper shadow-frog">
          <CardContent className="flex flex-col items-start gap-4 p-6 sm:p-8">
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-extrabold text-frog-ink">
                {t("emptyTitle")}
              </h2>
              <p className="max-w-xl text-sm text-frog-ink/80">
                {t("emptyBody")}
              </p>
            </div>
            <Button asChild variant="lime" size="lg">
              <Link href="/events">
                {t("emptyCta")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {bookings.map((booking) => {
            const eventTitle = booking.event
              ? locale === "en"
                ? booking.event.titleEn
                : booking.event.titleFr
              : `#${booking.eventId}`;
            const isFree =
              booking.paymentStatus === "free" ||
              booking.event?.priceCentimes === 0;
            const isConfirmed = booking.status === "confirmed";
            const isAttended = booking.status === "attended";
            const canShowPass =
              (isConfirmed || isAttended) && booking.ticket !== null;
            const isCancelling = cancellingId === booking.reservationId;
            const reminderOpen = expandedReminderIds.includes(
              booking.reservationId,
            );
            const passOpen = expandedPassIds.includes(booking.reservationId);

            const reminderPreview =
              reminderOpen && booking.event && booking.ticket
                ? buildSimulatedBookingNotification({
                    kind: "reminder",
                    locale,
                    eventTitle,
                    startsAt: booking.event.startsAt,
                    endsAt: booking.event.endsAt,
                    priceCentimes: booking.event.priceCentimes,
                    ticketCode: booking.ticket.ticketCode,
                    memberCode: memberCode || "FROG",
                  })
                : null;

            return (
              <Card
                key={booking.reservationId}
                className="overflow-hidden border-2 border-frog-ink bg-frog-paper shadow-frog"
              >
                <CardHeader className="flex flex-col gap-3 border-b-2 border-frog-ink bg-frog-cream sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {renderStatusBadge(booking.status)}
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {isFree
                          ? t("paymentFree")
                          : booking.event
                            ? `${formatMad(booking.event.priceCentimes, { locale })} · ${t("paymentCounter")}`
                            : t("paymentCounter")}
                      </Badge>
                    </div>
                    <CardTitle className="font-display text-lg font-extrabold text-frog-ink sm:text-xl">
                      {eventTitle}
                    </CardTitle>
                  </div>

                  {booking.ticket ? (
                    <div className="rounded-lg border-2 border-frog-ink bg-frog-paper px-3 py-2 text-left sm:text-right">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-frog-espresso">
                        {t("ticketCodeLabel")}
                      </p>
                      <p className="font-mono text-sm font-extrabold text-frog-forest">
                        {booking.ticket.ticketCode}
                      </p>
                    </div>
                  ) : null}
                </CardHeader>

                <CardContent className="space-y-4 p-5">
                  {booking.event ? (
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-frog-ink/85">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Calendar
                          className="h-4 w-4 text-frog-forest"
                          aria-hidden="true"
                        />
                        {formatCasablancaDate(booking.event.startsAt, locale)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold">
                        <Clock
                          className="h-4 w-4 text-frog-forest"
                          aria-hidden="true"
                        />
                        {formatCasablancaTime(booking.event.startsAt, locale)} –{" "}
                        {formatCasablancaTime(booking.event.endsAt, locale)} (
                        {t("timezoneNote")})
                      </span>
                      <span className="font-mono text-xs text-frog-espresso">
                        {t("seatsLabel", { count: booking.seats })}
                      </span>
                    </div>
                  ) : null}

                  {booking.ticket?.checkedInAt ? (
                    <p className="inline-flex items-center gap-1.5 rounded-md border border-frog-forest/30 bg-frog-lime/25 px-3 py-1.5 font-mono text-xs text-frog-forest">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("checkedInAt", {
                        date: formatCasablancaDate(
                          booking.ticket.checkedInAt,
                          locale,
                        ),
                        time: formatCasablancaTime(
                          booking.ticket.checkedInAt,
                          locale,
                        ),
                      })}
                    </p>
                  ) : null}

                  {booking.cancelledAt ? (
                    <p className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 font-mono text-xs text-red-800">
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("cancelledAt", {
                        date: formatCasablancaDate(booking.cancelledAt, locale),
                        time: formatCasablancaTime(booking.cancelledAt, locale),
                      })}
                    </p>
                  ) : null}

                  {/* Actions Row */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {canShowPass ? (
                      <Button
                        type="button"
                        variant={passOpen ? "default" : "lime"}
                        size="sm"
                        aria-expanded={passOpen}
                        onClick={() => toggleSessionPass(booking.reservationId)}
                      >
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                        {passOpen
                          ? t("ticketPass.hidePassButton")
                          : t("ticketPass.showPassButton")}
                      </Button>
                    ) : null}

                    {booking.event && booking.event.status === "published" ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/events/${booking.event.slug}`}>
                          {t("viewEvent")}
                        </Link>
                      </Button>
                    ) : null}

                    {booking.event && booking.ticket && isConfirmed ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={reminderOpen}
                        onClick={() => toggleReminder(booking.reservationId)}
                      >
                        <Bell className="h-4 w-4" aria-hidden="true" />
                        {reminderOpen
                          ? t("reminderToggleHide")
                          : t("reminderToggleShow")}
                      </Button>
                    ) : null}

                    {isConfirmed ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={isCancelling || cancellingId !== null}
                        onClick={() => handleCancel(booking.reservationId)}
                        className="sm:ml-auto"
                      >
                        {isCancelling ? (
                          <>
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                            {t("cancelling")}
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            {t("cancelCta")}
                          </>
                        )}
                      </Button>
                    ) : null}
                  </div>

                  {/* Perforated Session Pass Ticket Stub (Stitch v2.1 Mockup #3, D007 strict) */}
                  {canShowPass && passOpen && booking.ticket ? (
                    <div className="space-y-2 pt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-frog-espresso">
                          {t("ticketPass.headerStrip")}
                        </span>
                        <Badge
                          variant="lime"
                          className="font-mono text-[10px] uppercase"
                        >
                          {t("ticketPass.liveStub")}
                        </Badge>
                      </div>

                      <div className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-cream shadow-frog-sm">
                        <div className="space-y-2.5 border-b-2 border-frog-ink bg-frog-forest p-4 text-frog-cream sm:p-5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge
                              variant="lime"
                              className="font-mono text-[10px] uppercase"
                            >
                              {t("ticketPass.limitedEntry")}
                            </Badge>
                            <span className="font-mono text-xs font-bold tracking-wider text-frog-lime">
                              #{booking.ticket.ticketCode}
                            </span>
                          </div>
                          <p className="font-display text-lg font-extrabold leading-tight sm:text-xl">
                            {eventTitle}
                          </p>
                          <div className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-frog-cream/25 bg-frog-ink/35 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-frog-cream">
                            <MapPin
                              className="h-3.5 w-3.5 shrink-0 text-frog-lime"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {t("ticketPass.locationPill")}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 bg-frog-paper p-4 sm:grid-cols-2">
                          <div className="rounded-xl border-2 border-frog-ink/20 bg-frog-cream p-3">
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
                              {t("ticketPass.dateTimeLabel")}
                            </p>
                            {booking.event ? (
                              <>
                                <p className="mt-1 font-display text-sm font-bold text-frog-ink">
                                  {formatCasablancaDate(
                                    booking.event.startsAt,
                                    locale,
                                  )}
                                </p>
                                <p className="font-mono text-xs font-semibold text-frog-espresso">
                                  {formatCasablancaTime(
                                    booking.event.startsAt,
                                    locale,
                                  )}{" "}
                                  –{" "}
                                  {formatCasablancaTime(
                                    booking.event.endsAt,
                                    locale,
                                  )}
                                </p>
                              </>
                            ) : null}
                          </div>

                          <div className="rounded-xl border-2 border-frog-ink/20 bg-frog-cream p-3">
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
                              {t("ticketPass.attendeeLabel")}
                            </p>
                            <p className="mt-1 truncate font-display text-sm font-bold text-frog-ink">
                              {memberName || memberCode}
                            </p>
                            <p className="font-mono text-xs font-semibold text-frog-forest">
                              {memberCode}
                            </p>
                          </div>
                        </div>

                        {/* Dark Forest Counter Entrance Pass Code Box */}
                        <div className="bg-frog-paper px-4 pb-2">
                          <div className="rounded-2xl border-2 border-frog-ink bg-frog-forest p-4 text-center text-frog-cream">
                            <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-frog-lime">
                              {t("ticketPass.scanAtEntrance")}
                            </p>
                            <QrViewfinderFrame
                              variant="lime"
                              className="mx-auto max-w-[260px]"
                            >
                              <div className="w-full rounded-xl border-2 border-frog-ink bg-frog-paper px-4 py-3 text-center text-frog-ink">
                                <p className="font-mono text-lg font-extrabold tracking-widest text-frog-forest">
                                  {booking.ticket.ticketCode}
                                </p>
                                <p className="mt-1 text-[11px] text-frog-espresso">
                                  {t("qrOneTimeNoticeTitle")}
                                </p>
                              </div>
                            </QrViewfinderFrame>
                          </div>
                        </div>

                        <div className="bg-frog-paper">
                          <PerforatedDivider notchClassName="bg-frog-cream" />
                        </div>

                        <div className="bg-frog-paper px-5 pb-4">
                          <AnalogBarcode
                            code={booking.ticket.ticketCode}
                            subCaption={t("ticketPass.archiveFooter")}
                            barHeightClassName="h-9"
                          />
                        </div>

                        {/* Payment Confirmation Row (D007 strict: Pay at Counter or Free Entry) */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-frog-ink bg-frog-cream px-5 py-3">
                          <div>
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
                              {t("ticketPass.paymentConfirmationLabel")}
                            </p>
                            <p className="font-display text-sm font-bold text-frog-ink">
                              {isFree
                                ? t("ticketPass.freeEntryRow")
                                : t("ticketPass.payAtCounterRow")}
                            </p>
                          </div>
                          <span className="font-display text-base font-extrabold text-frog-forest tabular-nums">
                            {isFree
                              ? t("ticketPass.freeEntryRow")
                              : booking.event
                                ? formatMad(booking.event.priceCentimes, {
                                    locale,
                                  })
                                : t("ticketPass.payAtCounterRow")}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Simulated Reminder Preview (Zero External Email) */}
                  {reminderPreview ? (
                    <div className="space-y-2 rounded-xl border-2 border-frog-ink bg-frog-cream p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-frog-forest">
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                          {reminderPreview.subject}
                        </span>
                        <Badge
                          variant="lime"
                          className="font-mono text-[10px] uppercase"
                        >
                          {t("simulatedBadge")}
                        </Badge>
                      </div>
                      <ul className="space-y-1 text-xs text-frog-ink/85">
                        {reminderPreview.bodyLines.map((line, idx) => (
                          <li key={idx}>{line}</li>
                        ))}
                      </ul>
                      <p className="font-mono text-[10px] text-frog-espresso">
                        {t("simulatedDisclaimer")}
                      </p>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
