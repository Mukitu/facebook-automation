"use client";

import * as React from "react";
import { PageHeader, SectionCard, StatCard } from "@/components/dashboard/page-header";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Download,
  MessagesSquare,
  Sparkles,
  Clock,
  Hourglass,
  BarChart3,
  BookOpen,
  HelpCircle,
} from "lucide-react";
import { downloadCsv } from "@/lib/products/csv";
import { toast } from "@/components/ui/toast";
import { formatDateTime, formatDate } from "@/lib/utils";
import type { AnalyticsSnapshot } from "@/lib/analytics/aggregator";
import {
  MessagesLineChart,
  LatencyAreaChart,
  ChannelPieChart,
  TopProductsBarChart,
} from "@/components/dashboard/analytics-charts-lazy";

type Range = "24h" | "7d" | "30d" | "90d";

const RANGE_LABELS: Record<Range, string> = {
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
};

export default function AnalyticsPage() {
  const [range, setRange] = React.useState<Range>("7d");
  const [snap, setSnap] = React.useState<AnalyticsSnapshot | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics/snapshot?range=${range}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed");
      }
      const json = (await res.json()) as AnalyticsSnapshot;
      setSnap(json);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [range]);

  React.useEffect(() => {
    load();
  }, [load]);

  const onExport = () => {
    if (!snap) return;
    const headers = ["day", "messages", "comments", "aiReplies", "handoffs", "avgLatencyMs"];
    const rows = snap.series.map((s) =>
      [
        s.day,
        s.messages,
        s.comments,
        s.aiReplies,
        s.handoffs,
        Math.round(s.avgLatencyMs),
      ].join(","),
    );
    const csv = [headers.join(","), ...rows].join("\n");
    downloadCsv(`analytics-${range}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const totals = snap?.totals;
  const accuracyPct = totals ? Math.round(totals.aiAccuracy * 100) : 0;

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Track how your AI is performing across pages, products and topics."
        actions={
          <>
            <Select value={range} onChange={(e) => setRange(e.target.value as Range)} className="w-36">
              {(Object.keys(RANGE_LABELS) as Range[]).map((k) => (
                <option key={k} value={k}>
                  {RANGE_LABELS[k]}
                </option>
              ))}
            </Select>
            <Button variant="outline" onClick={onExport} disabled={!snap}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Messages handled"
          value={totals?.messages ?? 0}
          icon={MessagesSquare}
          delta={RANGE_LABELS[range]}
        />
        <StatCard
          label="Comments replied"
          value={totals?.comments ?? 0}
          icon={MessagesSquare}
          delta={RANGE_LABELS[range]}
        />
        <StatCard
          label="AI accuracy"
          value={`${accuracyPct}%`}
          icon={Sparkles}
          tone="success"
          delta="Successful replies"
        />
        <StatCard
          label="Avg response"
          value={`${((totals?.avgResponseMs ?? 0) / 1000).toFixed(1)}s`}
          icon={Clock}
          delta={`${totals?.aiReplies ?? 0} AI replies`}
        />
        <StatCard
          label="Saved time"
          value={`${Math.round((totals?.savedMinutes ?? 0) / 60)}h`}
          icon={Hourglass}
          delta={`${totals?.savedMinutes ?? 0} minutes`}
          tone="success"
        />
        <StatCard
          label="Handoffs to humans"
          value={totals?.handoffs ?? 0}
          icon={HelpCircle}
          delta="Routed to team"
        />
        <StatCard
          label="Top products"
          value={snap?.topProducts.length ?? 0}
          icon={BookOpen}
          delta="Mentioned this period"
        />
        <StatCard
          label="Top questions"
          value={snap?.topQuestions.length ?? 0}
          icon={BarChart3}
          delta="Asked by customers"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Messages vs. AI replies" description="Daily volume">
          <MessagesLineChart data={snap?.series ?? []} />
        </SectionCard>

        <SectionCard title="Response latency" description="Average ms per day">
          <LatencyAreaChart data={snap?.series ?? []} />
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <SectionCard title="Channel mix" description="Where interactions come from" className="lg:col-span-1">
          <ChannelPieChart data={snap?.bySource ?? []} />
        </SectionCard>

        <SectionCard
          title="Top products by mentions"
          description={`${RANGE_LABELS[range]}`}
          className="lg:col-span-2"
        >
          <TopProductsBarChart data={snap?.topProducts ?? []} />
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <SectionCard
          title="Popular questions"
          description="Most-asked words from customer messages"
        >
          {loading && !snap ? (
            <p className="py-4 text-sm text-muted-foreground">Loading…</p>
          ) : (snap?.topQuestions ?? []).length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Not enough data yet. The model needs a few conversations to learn what to surface.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {(snap?.topQuestions ?? []).map((q) => (
                <li key={q.question} className="flex items-center justify-between py-2 text-sm">
                  <span className="capitalize">{q.question}</span>
                  <span className="text-muted-foreground">{q.hits} mentions</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="FAQ matches"
          description="Which knowledge entries are getting hit"
        >
          {(snap?.topFaq ?? []).length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              No FAQ matches recorded yet. Add FAQ entries to your knowledge base.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {(snap?.topFaq ?? []).map((q) => (
                <li key={q.question} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="truncate">{q.question}</span>
                  <FaqHits count={q.hits} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {snap && (
        <p className="mt-4 text-xs text-muted-foreground">
          Window: {formatDate(snap.range.from)} → {formatDateTime(snap.range.to)} ·
          Updated just now
        </p>
      )}
    </>
  );
}

function FaqHits({ count }: { count: number }) {
  return (
    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
      {count}× matched
    </span>
  );
}
