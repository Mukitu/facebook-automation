"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Sparkles, Loader2 } from "lucide-react";
import { PRICING_PLANS } from "@/lib/config";
import { cn, formatDate } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { PlanBadge } from "@/components/billing/feature-lock";
import {
  PLAN_LIMITS,
  type PlanId,
  type Usage,
} from "@/lib/billing/plans";

type SubState = {
  plan: PlanId;
  status: string;
  period_end: string | null;
  cancel_at_period_end: boolean;
  trial_ends_at: string | null;
};

const USAGE_LABELS: Record<keyof Usage, string> = {
  pages: "Facebook pages",
  replies: "AI replies / month",
  scheduledPosts: "Scheduled posts",
  products: "Products",
  faq: "FAQ entries",
  knowledge: "Knowledge entries",
};

const USAGE_KEYS: Record<keyof Usage, keyof (typeof PLAN_LIMITS)["pro"]> = {
  pages: "maxPages",
  replies: "maxRepliesPerMonth",
  scheduledPosts: "maxScheduledPosts",
  products: "maxProducts",
  faq: "maxFaq",
  knowledge: "maxKnowledge",
};

export default function SubscriptionPage() {
  const [sub, setSub] = React.useState<SubState | null>(null);
  const [usage, setUsage] = React.useState<Usage | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<string | null>(null);
  const supabase = createClient();

  const load = React.useCallback(async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }
    const { data: subRow } = await supabase
      .from("subscriptions")
      .select(
        "plan,status,current_period_end,period_end,cancel_at_period_end,trial_ends_at",
      )
      .eq("user_id", user.id)
      .maybeSingle();

    setSub(
      subRow
        ? {
            plan: (subRow.plan as PlanId) ?? "free",
            status: subRow.status ?? "active",
            period_end: subRow.current_period_end ?? subRow.period_end ?? null,
            cancel_at_period_end: subRow.cancel_at_period_end ?? false,
            trial_ends_at: subRow.trial_ends_at ?? null,
          }
        : { plan: "free", status: "active", period_end: null, cancel_at_period_end: false, trial_ends_at: null },
    );

    // Load usage in parallel
    const counts = await Promise.all([
      supabase.from("facebook_pages").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      supabase.from("reply_logs").select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gte("created_at", new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()),
      supabase.from("scheduled_posts").select("id", { count: "exact", head: true })
        .eq("user_id", user.id).neq("status", "published"),
      supabase.from("products").select("id", { count: "exact", head: true })
        .eq("user_id", user.id).neq("status", "archived"),
      supabase.from("faq").select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase.from("knowledge").select("id", { count: "exact", head: true })
        .eq("user_id", user.id).eq("is_active", true),
    ]);
    setUsage({
      pages: counts[0].count ?? 0,
      replies: counts[1].count ?? 0,
      scheduledPosts: counts[2].count ?? 0,
      products: counts[3].count ?? 0,
      faq: counts[4].count ?? 0,
      knowledge: counts[5].count ?? 0,
    });
    setLoading(false);
  }, [supabase]);

  React.useEffect(() => {
    load();
  }, [load]);

  const onSubscribe = async (planId: string) => {
    setBusy(planId);
    try {
      const res = await fetch("/api/billing/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed");
      toast.success(
        planId === "free"
          ? "Switched to Starter."
          : `Welcome to ${planId === "pro" ? "Growth" : "Business"}!`,
      );
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const onCancel = async () => {
    if (!confirm("Cancel at the end of the current period?")) return;
    setBusy("cancel");
    try {
      const res = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ immediate: false }),
      });
      if (!res.ok) throw new Error("Failed");
      toast.success("Subscription will end at the period end.");
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const onRenew = async () => {
    setBusy("renew");
    try {
      const res = await fetch("/api/billing/renew", { method: "POST" });
      if (!res.ok) throw new Error("Failed");
      toast.success("Subscription renewed.");
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const currentPlan: PlanId = sub?.plan ?? "free";
  const limits = PLAN_LIMITS[currentPlan];

  return (
    <>
      <PageHeader
        title="Subscription"
        description="Manage your plan and unlock more capacity."
        actions={
          sub && <PlanBadge plan={currentPlan} status={sub.status} />
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Plan</p>
          <p className="mt-1 text-2xl font-bold capitalize">
            {PRICING_PLANS.find((p) => p.id === currentPlan)?.name ?? "Starter"}
          </p>
          <p className="text-sm text-muted-foreground">
            ${PRICING_PLANS.find((p) => p.id === currentPlan)?.price ?? 0} / month
          </p>
        </div>
        <div className="rounded-lg border border-border p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Renews</p>
          <p className="mt-1 text-2xl font-bold">
            {sub?.period_end ? formatDate(sub.period_end) : "—"}
          </p>
          <p className="text-sm text-muted-foreground">
            {sub?.cancel_at_period_end ? "Cancels at period end" : "Auto-renew on"}
          </p>
        </div>
        <div className="rounded-lg border border-border p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Trial</p>
          <p className="mt-1 text-2xl font-bold">
            {sub?.trial_ends_at ? formatDate(sub.trial_ends_at) : "—"}
          </p>
          <p className="text-sm text-muted-foreground">
            {sub?.trial_ends_at
              ? new Date(sub.trial_ends_at).getTime() > Date.now()
                ? "Active trial"
                : "Expired"
              : "No trial"}
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {PRICING_PLANS.map((plan) => {
          const popular = "popular" in plan && plan.popular;
          const isCurrent = currentPlan === plan.id;
          return (
            <Card
              key={plan.id}
              className={cn(
                "relative p-6",
                popular ? "border-primary shadow-2xl" : "border-border",
                isCurrent && "ring-2 ring-primary",
              )}
            >
              {popular && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2">
                  Most popular
                </Badge>
              )}
              {isCurrent && (
                <Badge
                  variant="success"
                  className="absolute -top-3 right-4"
                >
                  Current plan
                </Badge>
              )}
              <h3 className="text-lg font-semibold">{plan.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
              <p className="mt-4 text-3xl font-bold">
                ${plan.price}
                <span className="text-base font-normal text-muted-foreground">
                  /mo
                </span>
              </p>
              <ul className="mt-5 space-y-2 text-sm">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 text-primary" />
                    {f}
                  </li>
                ))}
              </ul>
              <Button
                className="mt-6 w-full"
                variant={popular ? "gradient" : "outline"}
                loading={busy === plan.id}
                disabled={isCurrent}
                onClick={() => onSubscribe(plan.id)}
              >
                {isCurrent
                  ? "Current plan"
                  : plan.id === "free"
                    ? "Downgrade to Starter"
                    : `Upgrade to ${plan.name}`}
              </Button>
            </Card>
          );
        })}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Plan management"
          description="Renew early or cancel at the end of the period."
        >
          {loading ? (
            <p className="py-4 text-sm text-muted-foreground">Loading…</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={onRenew}
                loading={busy === "renew"}
                disabled={currentPlan === "free"}
              >
                Renew now
              </Button>
              <Button
                variant="outline"
                onClick={onCancel}
                loading={busy === "cancel"}
                disabled={currentPlan === "free" || sub?.cancel_at_period_end}
              >
                Cancel subscription
              </Button>
              <Button asChild variant="ghost">
                <a href="/dashboard/billing">View billing history →</a>
              </Button>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Your usage"
          description="Live counts from your workspace."
        >
          {!usage ? (
            <p className="py-4 text-sm text-muted-foreground">Loading…</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {(Object.keys(USAGE_LABELS) as (keyof Usage)[]).map((k) => {
                const cap = limits[USAGE_KEYS[k]];
                const used = usage[k];
                const capText = Number.isFinite(cap as number) ? cap : "∞";
                const pct = Number.isFinite(cap as number) && (cap as number) > 0 ? (used / (cap as number)) * 100 : 0;
                return (
                  <li
                    key={k}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="text-muted-foreground">
                      {USAGE_LABELS[k]}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-medium">
                        {used} / {capText}
                      </span>
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            pct >= 90
                              ? "bg-destructive"
                              : pct >= 70
                                ? "bg-warning"
                                : "bg-primary",
                          )}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>
      </div>

      <Card className="mt-8 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold">Need something custom?</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              We offer agency and white-label plans with custom quotas and SLAs.
            </p>
          </div>
          <Button asChild variant="outline">
            <a href="/#contact">
              <Sparkles className="h-4 w-4" /> Contact sales
            </a>
          </Button>
        </div>
      </Card>
    </>
  );
}
