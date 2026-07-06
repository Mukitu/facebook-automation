import * as React from "react";
import { cn } from "@/lib/utils";

export function Avatar({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-muted text-xs font-semibold text-muted-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function AvatarFallback({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}
