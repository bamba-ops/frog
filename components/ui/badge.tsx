import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-frog-ink bg-frog-forest text-frog-cream",
        lime: "border-frog-ink bg-frog-lime text-frog-ink",
        sage: "border-frog-ink/40 bg-frog-sage/45 text-frog-ink",
        espresso: "border-frog-ink bg-frog-espresso text-frog-cream",
        secondary: "border-frog-ink/25 bg-muted text-foreground",
        destructive: "border-frog-ink bg-destructive text-destructive-foreground",
        outline: "border-frog-ink bg-frog-paper text-frog-ink",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
