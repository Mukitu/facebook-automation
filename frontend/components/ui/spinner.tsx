import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Spinner — uses Loader2 from lucide with a `motion-safe` spin animation.
 * Pass any Tailwind sizing class (e.g. `h-4 w-4`, `h-8 w-8`).
 */
export function Spinner({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn("inline-flex", className)}
      {...props}
    >
      <Loader2 className="h-full w-full animate-spin motion-reduce:animate-none" />
    </div>
  );
}
