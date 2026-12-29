import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";

export type SimulatedNotificationKind = "confirmation" | "reminder";
export type SimulatedNotificationLocale = "fr" | "en";

export interface SimulatedBookingNotificationInput {
  kind: SimulatedNotificationKind;
  locale: SimulatedNotificationLocale;
  eventTitle: string;
  startsAt: string | Date;
  endsAt: string | Date;
  priceCentimes: number;
  ticketCode: string;
  memberCode: string;
}

export interface SimulatedBookingNotification {
  mode: "simulated";
  kind: SimulatedNotificationKind;
  locale: SimulatedNotificationLocale;
  subject: string;
  bodyLines: string[];
  formattedDate: string;
  formattedTimeRange: string;
  formattedPrice: string;
  generatedAt: string;
}

/**
 * Pure builder for simulated workshop/event booking notifications.
 * Performs ZERO network calls, sends ZERO external emails (no Resend),
 * and contains ZERO PII (no email address, phone number, or personal identifiers).
 */
export function buildSimulatedBookingNotification(
  input: SimulatedBookingNotificationInput,
): SimulatedBookingNotification {
  const {
    kind,
    locale,
    eventTitle,
    startsAt,
    endsAt,
    priceCentimes,
    ticketCode,
    memberCode,
  } = input;

  const formattedDate = formatCasablancaDate(startsAt, locale);
  const startTime = formatCasablancaTime(startsAt, locale);
  const endTime = formatCasablancaTime(endsAt, locale);
  const formattedTimeRange = `${startTime} – ${endTime}`;

  const isFree = priceCentimes === 0;
  const formattedPrice = isFree
    ? locale === "fr"
      ? "Gratuit"
      : "Free"
    : formatMad(priceCentimes, { locale });

  const subject =
    locale === "fr"
      ? kind === "confirmation"
        ? `FROG Coffee Club · Confirmation de place — ${eventTitle}`
        : `FROG Coffee Club · Rappel d'atelier — ${eventTitle}`
      : kind === "confirmation"
        ? `FROG Coffee Club · Seat confirmed — ${eventTitle}`
        : `FROG Coffee Club · Workshop reminder — ${eventTitle}`;

  const bodyLines =
    locale === "fr"
      ? [
          kind === "confirmation"
            ? `Votre place est réservée pour « ${eventTitle} ».`
            : `Rappel : votre atelier « ${eventTitle} » approche.`,
          `Date : ${formattedDate} · ${formattedTimeRange} (Africa/Casablanca)`,
          isFree
            ? `Tarif : ${formattedPrice}`
            : `Tarif : ${formattedPrice} (règlement au comptoir)`,
          `Billet : ${ticketCode} · Carte membre : ${memberCode}`,
          "Aperçu simulé uniquement — aucun e-mail externe envoyé.",
        ]
      : [
          kind === "confirmation"
            ? `Your seat is reserved for "${eventTitle}".`
            : `Reminder: your workshop "${eventTitle}" is coming up.`,
          `Date: ${formattedDate} · ${formattedTimeRange} (Africa/Casablanca)`,
          isFree
            ? `Price: ${formattedPrice}`
            : `Price: ${formattedPrice} (pay at counter)`,
          `Ticket: ${ticketCode} · Member card: ${memberCode}`,
          "Simulated preview only — no external email sent.",
        ];

  return {
    mode: "simulated",
    kind,
    locale,
    subject,
    bodyLines,
    formattedDate,
    formattedTimeRange,
    formattedPrice,
    generatedAt: new Date().toISOString(),
  };
}
