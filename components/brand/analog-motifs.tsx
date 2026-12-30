import type { ReactNode } from "react";
import { Coffee, Disc3 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PerforatedDividerProps {
  /** Background class for the semicircular side cutouts (should match outer card surroundings, e.g. "bg-frog-cream"). */
  notchClassName?: string;
  /** Border color class for the cutout rings (defaults to "border-frog-ink"). */
  notchBorderClassName?: string;
  /** Border color class for the horizontal dashed tear line (defaults to "border-frog-ink/30"). */
  lineClassName?: string;
  className?: string;
}

/**
 * Dashed ticket tear line with semicircular left/right cutouts.
 * Place inside a ticket container with `overflow-hidden` so cutouts align flush with outer borders.
 */
export function PerforatedDivider({
  notchClassName = "bg-frog-cream",
  notchBorderClassName = "border-frog-ink",
  lineClassName = "border-frog-ink/30",
  className,
}: PerforatedDividerProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("relative flex items-center py-2", className)}
    >
      <span
        className={cn(
          "pointer-events-none absolute -left-3.5 h-6 w-6 rounded-full border-2",
          notchBorderClassName,
          notchClassName,
        )}
      />
      <div className={cn("w-full border-t-2 border-dashed", lineClassName)} />
      <span
        className={cn(
          "pointer-events-none absolute -right-3.5 h-6 w-6 rounded-full border-2",
          notchBorderClassName,
          notchClassName,
        )}
      />
    </div>
  );
}

export interface AnalogBarcodeProps {
  /** Opaque, zero-PII code string (e.g. "FROG-0240" or "FROG-EV-042"). */
  code: string;
  /** Optional override for the caption shown below the bars; defaults to `code`. */
  caption?: string;
  /** Optional trailing metadata separated by ` // ` (e.g. "CASABLANCA CLUB ARCHIVE"). */
  subCaption?: string;
  /** Set true to omit the visible mono caption below the SVG strip. */
  hideCaption?: boolean;
  /** Height class for the SVG strip (defaults to "h-10"). */
  barHeightClassName?: string;
  className?: string;
  captionClassName?: string;
}

interface BarcodeRect {
  x: number;
  width: number;
}

function buildDeterministicBars(seedInput: string): BarcodeRect[] {
  const normalized = seedInput.trim() || "FROG-CLUB";
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const bars: BarcodeRect[] = [
    { x: 0, width: 2 },
    { x: 4, width: 2 },
  ];

  const barWidths = [1.5, 2.5, 3.5, 5];
  const gapWidths = [1.5, 2.5, 3.5];

  let cursor = 9;
  let step = 0;
  while (cursor < 208) {
    hash ^= (normalized.charCodeAt(step % normalized.length) + step * 31) >>> 0;
    hash = Math.imul(hash, 16777619) >>> 0;

    const w = barWidths[hash % barWidths.length] ?? 2;
    const g = gapWidths[(hash >>> 4) % gapWidths.length] ?? 2;

    if (cursor + w > 210) {
      break;
    }

    bars.push({ x: Number(cursor.toFixed(1)), width: w });
    cursor += w + g;
    step += 1;
  }

  bars.push({ x: 214, width: 2 }, { x: 218, width: 2 });
  return bars;
}

/**
 * Deterministic, zero-PII decorative SVG vertical bar strip derived from an opaque code.
 * The SVG is strictly decorative (`aria-hidden="true"`) and pairs with an optional mono caption.
 */
export function AnalogBarcode({
  code,
  caption,
  subCaption,
  hideCaption = false,
  barHeightClassName = "h-10",
  className,
  captionClassName,
}: AnalogBarcodeProps) {
  const bars = buildDeterministicBars(code);
  const displayCaption = caption ?? code;

  return (
    <div className={cn("w-full", className)}>
      <svg
        viewBox="0 0 220 40"
        preserveAspectRatio="none"
        aria-hidden="true"
        className={cn("block w-full text-frog-ink", barHeightClassName)}
      >
        {bars.map((bar, index) => (
          <rect
            key={`${bar.x}-${index}`}
            x={bar.x}
            y={0}
            width={bar.width}
            height={40}
            fill="currentColor"
          />
        ))}
      </svg>
      {!hideCaption ? (
        <p
          className={cn(
            "mt-1.5 truncate text-center font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-frog-espresso tabular-nums",
            captionClassName,
          )}
        >
          {displayCaption}
          {subCaption ? ` // ${subCaption}` : ""}
        </p>
      ) : null}
    </div>
  );
}

export interface QrViewfinderFrameProps {
  children: ReactNode;
  /** Corner reticle color: "ink" for paper/cream surfaces, "lime" for dark forest surfaces. */
  variant?: "ink" | "lime";
  /** Renders a slim electric-lime horizontal bar above the framed QR (Stitch v2.1 Mockup #6). */
  showTopAccent?: boolean;
  className?: string;
  contentClassName?: string;
}

/**
 * Four-corner optical aiming reticle wrapper for QR passes, tickets, and camera viewports.
 */
export function QrViewfinderFrame({
  children,
  variant = "ink",
  showTopAccent = false,
  className,
  contentClassName,
}: QrViewfinderFrameProps) {
  const cornerColor =
    variant === "lime" ? "border-frog-lime" : "border-frog-ink";

  return (
    <div
      className={cn(
        "relative inline-flex w-full items-center justify-center p-3 sm:p-4",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-0 top-0 h-4 w-4 rounded-tl-sm border-l-2 border-t-2",
          cornerColor,
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute right-0 top-0 h-4 w-4 rounded-tr-sm border-r-2 border-t-2",
          cornerColor,
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute bottom-0 left-0 h-4 w-4 rounded-bl-sm border-b-2 border-l-2",
          cornerColor,
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute bottom-0 right-0 h-4 w-4 rounded-br-sm border-b-2 border-r-2",
          cornerColor,
        )}
      />

      <div
        className={cn(
          "relative flex w-full flex-col items-center justify-center",
          contentClassName,
        )}
      >
        {showTopAccent ? (
          <span
            aria-hidden="true"
            className="mb-2.5 h-1 w-full max-w-[220px] rounded-full bg-frog-lime"
          />
        ) : null}
        {children}
      </div>
    </div>
  );
}

export interface CassetteTapeStripProps {
  /** Primary uppercase mono tape label (e.g. "CASSETTE C90 · SIDE A // GAUTHIER TAPES"). */
  label: string;
  /** Optional trailing telemetry label (e.g. "33⅓ RPM"). */
  rightLabel?: string;
  className?: string;
}

/**
 * Dark Forest (#294936) analog footer strip with disc reel icon and electric-lime telemetry text.
 */
export function CassetteTapeStrip({
  label,
  rightLabel,
  className,
}: CassetteTapeStripProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 border-t-2 border-frog-ink bg-frog-forest px-4 py-2.5 text-frog-lime",
        className,
      )}
    >
      <span className="inline-flex min-w-0 items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em]">
        <Disc3 className="h-3.5 w-3.5 shrink-0 text-frog-lime" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      {rightLabel ? (
        <span className="shrink-0 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-frog-sage">
          {rightLabel}
        </span>
      ) : null}
    </div>
  );
}

export interface ConceptVisualFrameProps {
  /** Localized badge label (e.g. "Concept Visual") shown cleanly when no photo exists. */
  conceptLabel: string;
  /** Optional top-left badge/status element. */
  topLeftSlot?: ReactNode;
  /** Optional top-right badge/status element. */
  topRightSlot?: ReactNode;
  /** Optional bottom-left metadata pill. */
  bottomLeftSlot?: ReactNode;
  /** Optional bottom-right price or status pill. */
  bottomRightSlot?: ReactNode;
  /** Optional custom icon element; defaults to a Coffee icon. */
  icon?: ReactNode;
  /** Surface tone: "cream" | "sage" | "forest" (defaults to "cream"). */
  tone?: "cream" | "sage" | "forest";
  /** Compact height variant for dense 2-column grid cards. */
  compact?: boolean;
  className?: string;
}

/**
 * Neo-brutalist CSS/SVG visual header block for catalog and event cards when `imagePath` is null.
 */
export function ConceptVisualFrame({
  conceptLabel,
  topLeftSlot,
  topRightSlot,
  bottomLeftSlot,
  bottomRightSlot,
  icon,
  tone = "cream",
  compact = false,
  className,
}: ConceptVisualFrameProps) {
  const toneClasses =
    tone === "forest"
      ? "bg-frog-forest text-frog-cream"
      : tone === "sage"
        ? "bg-frog-sage/35 text-frog-ink"
        : "bg-frog-cream text-frog-forest";

  const ringColor =
    tone === "forest" ? "border-frog-sage/20" : "border-frog-ink/10";

  const captionColor =
    tone === "forest" ? "text-frog-sage" : "text-frog-espresso";

  return (
    <div
      className={cn(
        "bg-frog-grid relative flex flex-col justify-between overflow-hidden rounded-xl border-2 border-frog-ink",
        compact ? "min-h-[8.5rem] p-3" : "min-h-[11.5rem] p-4",
        toneClasses,
        className,
      )}
    >
      {/* Decorative analog vinyl groove rings */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border",
          ringColor,
        )}
      />
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -right-5 -top-5 h-20 w-20 rounded-full border",
          ringColor,
        )}
      />

      {/* Top slot row */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">{topLeftSlot}</div>
        <div className="flex flex-wrap items-center gap-1.5">{topRightSlot}</div>
      </div>

      {/* Centered concept emblem */}
      <div className="relative z-10 my-2 flex flex-col items-center justify-center gap-1.5 text-center">
        <span
          className={cn(
            "inline-flex h-10 w-10 items-center justify-center rounded-lg border-2 border-frog-ink shadow-frog-sm",
            tone === "forest"
              ? "bg-frog-paper text-frog-forest"
              : "bg-frog-paper text-frog-forest",
          )}
        >
          {icon ?? <Coffee className="h-5 w-5" aria-hidden="true" />}
        </span>
        <span
          className={cn(
            "font-mono text-[10px] font-semibold uppercase tracking-[0.16em]",
            captionColor,
          )}
        >
          {conceptLabel}
        </span>
      </div>

      {/* Bottom slot row */}
      {bottomLeftSlot || bottomRightSlot ? (
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {bottomLeftSlot}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {bottomRightSlot}
          </div>
        </div>
      ) : (
        <div aria-hidden="true" className="h-1" />
      )}
    </div>
  );
}
