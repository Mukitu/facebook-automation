"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, SectionCard, StatCard } from "@/components/dashboard/page-header";
import { DataTable, Pagination, SearchInput } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CreditCard, Download, RefreshCw, XCircle } from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { PlanBadge } from "@/components/billing/feature-lock";
import { downloadCsv, toCsv } from "@/lib/products/csv";
import type { PlanId } from "@/lib/billing/plans";

type Event = {
  id: string;
  type: string;
  plan: string | null;
  amount: number;
  currency: string;
  invoice_id: string | null;
  metadata: Record<string, unknown>;
  occurred_at: string;
};

type Sub = {
  plan: PlanId;
  status: string;
  period_end: string | null;
  cancel_at_period_end: boolean;
  current_period_start: string | null;
  current_period_end: string | null;
  trial_ends_at: string | null;
};

const STATUS_BADGE: Record<string, "success" | "warning" | "destructive" | "secondary"> = {
  active: "success",
  trialing: "success",
  past_due: "warning",
  cancelled: "destructive",
};

export default function BillingPage() {
  const [events, setEvents] = React.useState<Event[]>([]);
  const [count, setCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(10);
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [sub, setSub] = React.useState<Sub | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const supabase = createClient();

  const load = React.useCallback(async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }
    let q = supabase
      .from("billing_events")
      .select("*", { count: "exact" })
      .eq("user_id", user.id)
      .order("occurred_at", { ascending: false });
    if (search) q = q.or(`type.ilike.%${search}%,plan.ilike.%${search}%`);
    q = q.range((page - 1) * pageSize, page * pageSize - 1);
    const { data: rows, count: total } = await q;
    setEvents((rows as Event[]) ?? []);
    setCount(total ?? 0);

    const { data: subRow } = await supabase
      .from("subscriptions")
      .select(
        "plan,status,current_period_start,current_period_end,period_end,cancel_at_period_end,trial_ends_at",
      )
      .eq("user_id", user.id)
      .maybeSingle();
    setSub(
      subRow
        ? {
            plan: (subRow.plan as PlanId) ?? "free",
            status: subRow.status ?? "active",
            period_end: subRow.current_period_end ?? subRow.period_end ?? null,
            current_period_start: subRow.current_period_start ?? null,
            current_period_end: subRow.current_period_end ?? null,
            cancel_at_period_end: subRow.cancel_at_period_end ?? false,
            trial_ends_at: subRow.trial_ends_at ?? null,
          }
        : { plan: "free", status: "active", period_end: null, cancel_at_period_end: false, current_period_start: null, current_period_end: null, trial_ends_at: null },
    );
    setLoading(false);
  }, [supabase, page, pageSize, search]);

  React.useEffect(() => {
    load();
  }, [load]);

  const onExport = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: rows } = await supabase
      .from("billing_events")
      .select("*")
      .eq("user_id", user.id)
      .order("occurred_at", { ascending: false });
    const headers = ["occurred_at", "type", "plan", "amount", "currency", "invoice_id"];
    const csv = toCsv(
      headers,
      (rows ?? []).map((r: any) => ({
        occurred_at: r.occurred_at,
        type: r.type,
        plan: r.plan ?? "",
        amount: r.amount,
        currency: r.currency,
        invoice_id: r.invoice_id ?? "",
      })),
    );
    downloadCsv(`billing-${new Date().toISOString().slice(0, 10)}.csv`, csv);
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

  const totalSpent = events.reduce((s, e) => s + Number(e.amount ?? 0), 0);
  const lastCharge = events.find((e) => e.type === "renewed" || e.type === "created");

  return (
    <>
      <PageHeader
        title="Billing"
        description="Manage your payment method, plan and invoices."
        actions={
          sub && <PlanBadge plan={sub.plan} status={sub.status} />
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Current plan"
          value={sub?.plan ? sub.plan.toUpperCase() : "—"}
          icon={CreditCard}
          delta={
            sub?.cancel_at_period_end
              ? "Cancels at period end"
              : sub?.status ?? "active"
          }
        />
        <StatCard
          label="Total spent"
          value={formatCurrency(totalSpent)}
          icon={CreditCard}
          delta="All time"
        />
        <StatCard
          label="Last charge"
          value={lastCharge ? formatCurrency(lastCharge.amount) : "—"}
          icon={CreditCard}
          delta={lastCharge ? formatDateTime(lastCharge.occurred_at) : "No charges yet"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Current plan" className="lg:col-span-1">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold capitalize">
                {sub?.plan ?? "—"}
              </p>
              <p className="text-sm text-muted-foreground">
                {sub?.status === "active" ? "Active" : sub?.status}
              </p>
            </div>
            <Badge variant={STATUS_BADGE[sub?.status ?? "active"] ?? "secondary"}>
              {sub?.status ?? "active"}
            </Badge>
          </div>
          {sub?.period_end && (
            <p className="mt-3 text-sm text-muted-foreground">
              {sub.cancel_at_period_end
                ? `Ends on ${formatDateTime(sub.period_end)}`
                : `Renews on ${formatDateTime(sub.period_end)}`}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <a href="/dashboard/subscription">Change plan</a>
            </Button>
            <Button
              onClick={onRenew}
              loading={busy === "renew"}
              disabled={sub?.plan === "free"}
            >
              <RefreshCw className="h-4 w-4" /> Renew now
            </Button>
            <Button
              variant="outline"
              onClick={onCancel}
              loading={busy === "cancel"}
              disabled={sub?.plan === "free" || sub?.cancel_at_period_end}
            >
              <XCircle className="h-4 w-4" /> Cancel
            </Button>
          </div>
        </SectionCard>

        <SectionCard title="Payment method" className="lg:col-span-2">
          <div className="flex flex-wrap gap-2">
            {["card", "paypal", "bank"].map((m) => (
              <div
                key={m}
                className="flex-1 min-w-[160px] rounded-lg border border-border p-4"
              >
                <CreditCard className="h-5 w-5 text-primary" />
                <p className="mt-2 font-medium capitalize">{m}</p>
                <p className="text-xs text-muted-foreground">
                  {m === "card"
                    ? "Visa •••• 4242"
                    : m === "paypal"
                      ? "PayPal account"
                      : "ACH transfer"}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Demo view — full provider integration coming in v2.
          </p>
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard
          title="Billing history"
          description="Every charge, renewal and refund."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                placeholder="Search history…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-44 sm:w-64"
              />
              <Button variant="outline" onClick={onExport}>
                <Download className="h-4 w-4" /> Export CSV
              </Button>
            </div>
          }
        >
          <DataTable
            data={events}
            loading={loading}
            empty="No billing history yet."
            columns={[
              {
                key: "occurred_at",
                header: "Date",
                render: (r) => formatDateTime(r.occurred_at),
              },
              {
                key: "type",
                header: "Type",
                render: (r) => <Badge variant="secondary">{r.type}</Badge>,
              },
              {
                key: "plan",
                header: "Plan",
                render: (r) => (r.plan ? r.plan.toUpperCase() : "—"),
              },
              {
                key: "amount",
                header: "Amount",
                render: (r) => formatCurrency(Number(r.amount ?? 0), r.currency),
              },
              {
                key: "invoice",
                header: "Invoice",
                render: (r) =>
                  r.invoice_id ? (
                    <span className="font-mono text-xs">{r.invoice_id}</span>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
          <div className="mt-4">
            <Pagination
              page={page}
              pageSize={pageSize}
              count={count}
              onPageChange={setPage}
            />
          </div>
        </SectionCard>
      </div>
    </>
  );
}
