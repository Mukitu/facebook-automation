"use client";

import * as React from "react";
import Link from "next/link";
import { Lock, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/**
 * Feature-lock overlay — shows when a plan-gated feature is unavailable.
 * Used as a wrapper around dashboard sections that require a paid plan.
 */
export function FeatureLock({
  requiredPlan,
  feature,
  description,
  children,
}: {
  requiredPlan: "pro" | "business";
  feature: string;
  description?: string;
  children: React.ReactNode;
}) {
  const plan = requiredPlan === "business" ? "Business" : "Growth";
  return (
    <div className="relative">
      <div className="pointer-events-none select-none opacity-40 blur-[1px]">
        {children}
      </div>
      <div className="absolute inset-0 grid place-items-center">
        <Card className="w-full max-w-md border-primary/40 bg-card/95 shadow-xl">
          <div className="flex items-start gap-3 p-5">
            <div className="grid h-10 w-10 place-items-center rounded-md bg-primary/15 text-primary">
              <Lock className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold">{feature}</h3>
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                  {plan} plan
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {description ?? `This feature is included in the ${plan} plan.`}
              </p>
              <Button asChild className="mt-4 w-full">
                <Link href="/dashboard/subscription">
                  <Sparkles className="h-4 w-4" /> Upgrade to {plan}
                </Link>
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

/**
 * Inline pill — used in the header to show which plan the user is on.
 */
export function PlanBadge({
  plan,
  status,
}: {
  plan: "free" | "pro" | "business";
  status?: string;
}) {
  const styles: Record<string, string> = {
    free: "bg-muted text-muted-foreground",
    pro: "bg-primary/15 text-primary",
    business:
      "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm",
  };
  const labels: Record<string, string> = {
    free: "Starter",
    pro: "Growth",
    business: "Business",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${styles[plan]}`}
    >
      {plan === "business" && <Sparkles className="h-3 w-3" />}
      {labels[plan] ?? plan}
      {status && status !== "active" && (
        <span className="ml-1 rounded-full bg-background/30 px-1 text-[10px]">
          {status}
        </span>
      )}
    </span>
  );
}
