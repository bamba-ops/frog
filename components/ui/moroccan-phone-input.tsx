"use client";

import * as React from "react";
import { formatMoroccanNationalInput } from "@/lib/phone-ma";
import { cn } from "@/lib/utils";

export interface MoroccanPhoneInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  value: string;
  onChange: (formattedValue: string) => void;
  hasError?: boolean;
}

export const MoroccanPhoneInput = React.forwardRef<HTMLInputElement, MoroccanPhoneInputProps>(
  ({ value, onChange, hasError, className, placeholder = "6 12 34 56 78", ...props }, ref) => {
    function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
      const formatted = formatMoroccanNationalInput(e.target.value);
      onChange(formatted);
    }

    return (
      <div
        className={cn(
          "flex h-10 w-full overflow-hidden rounded-md border-2 bg-frog-cream transition-colors focus-within:border-frog-forest",
          hasError ? "border-destructive" : "border-frog-ink/30",
          className,
        )}
      >
        <span
          aria-hidden="true"
          className="inline-flex shrink-0 select-none items-center gap-1.5 border-r-2 border-frog-ink/20 bg-frog-sage/35 px-3 font-mono text-xs font-semibold text-frog-ink"
        >
          <span>🇲🇦</span>
          <span>+212</span>
        </span>
        <input
          ref={ref}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          aria-invalid={hasError ? true : undefined}
          className="h-full w-full bg-transparent px-3 font-mono text-sm text-frog-ink placeholder:text-frog-espresso/50 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          {...props}
        />
      </div>
    );
  },
);
MoroccanPhoneInput.displayName = "MoroccanPhoneInput";
