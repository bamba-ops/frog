import Image from "next/image";
import { cn } from "@/lib/utils";

export interface FrogLogoProps {
  /**
   * - `lockup`: Frog head icon + editorial "FROG COFFEE CLUB" text (ideal for mobile & desktop navbars)
   * - `stacked`: Full original stacked Logo A (frog head + FROG wordmark)
   * - `icon`: Exact cropped original Frog head only
   */
  variant?: "lockup" | "stacked" | "icon";
  /**
   * On dark Forest `#294936` backgrounds, wraps the original Logo A inside a crisp Warm Cream `#F5F0E6`
   * neo-brutalist badge (matching Stitch v2.1) so the original artwork is never recolored or redrawn.
   */
  surface?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  priority?: boolean;
  className?: string;
}

const ICON_DIMENSIONS = {
  sm: { width: 34, height: 20 },
  md: { width: 44, height: 25 },
  lg: { width: 64, height: 37 },
} as const;

const STACKED_DIMENSIONS = {
  sm: { width: 48, height: 39 },
  md: { width: 72, height: 58 },
  lg: { width: 108, height: 87 },
} as const;

export function FrogLogo({
  variant = "lockup",
  surface = "light",
  size = "md",
  priority = false,
  className,
}: FrogLogoProps) {
  if (variant === "stacked") {
    const dims = STACKED_DIMENSIONS[size];
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center",
          surface === "dark" &&
            "rounded-md border-2 border-frog-ink bg-frog-cream p-2 shadow-frog-sm",
          className,
        )}
      >
        <Image
          src="/brand/frog-logo-stacked.png"
          alt="FROG Coffee Club"
          width={dims.width}
          height={dims.height}
          sizes={`${dims.width}px`}
          priority={priority}
          className="h-auto w-auto select-none object-contain"
        />
      </span>
    );
  }

  const dims = ICON_DIMENSIONS[size];

  if (variant === "icon") {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md border border-frog-forest/20 bg-frog-cream p-1.5",
          surface === "dark" && "border-2 border-frog-ink shadow-frog-sm",
          className,
        )}
      >
        <Image
          src="/brand/frog-icon-head.png"
          alt="FROG"
          width={dims.width}
          height={dims.height}
          sizes={`${dims.width}px`}
          priority={priority}
          className="h-auto w-auto select-none object-contain"
        />
      </span>
    );
  }

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md border-2 border-frog-forest bg-frog-cream px-1.5 py-1",
          surface === "dark" && "border-frog-cream/90",
        )}
      >
        <Image
          src="/brand/frog-icon-head.png"
          alt=""
          aria-hidden="true"
          width={dims.width}
          height={dims.height}
          sizes={`${dims.width}px`}
          priority={priority}
          className="h-auto w-auto select-none object-contain"
        />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-display text-base font-bold tracking-tight sm:text-lg",
            surface === "dark" ? "text-frog-cream" : "text-frog-forest",
          )}
        >
          FROG
        </span>
        <span
          className={cn(
            "font-mono text-[10px] font-medium uppercase tracking-[0.16em]",
            surface === "dark" ? "text-frog-sage" : "text-frog-espresso",
          )}
        >
          Coffee Club
        </span>
      </span>
    </span>
  );
}
