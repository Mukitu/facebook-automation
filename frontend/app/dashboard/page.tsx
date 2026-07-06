"use client";

import * as React from "react";
import {
  Facebook,
  MessageSquare,
  MessagesSquare,
  CalendarClock,
  Sparkles,
  Crown,
  Plus,
  ArrowUpRight,
  Activity as ActivityIcon,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader, SectionCard, StatCard } from "@/components/dashboard/page-header";
import { MessagesChart, ChannelsChart } from "@/components/dashboard/overview-charts";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { relativeTime } from "@/lib/utils";
import { CardSkeleton } from "@/components/ui/skeleton";

export default function DashboardHome() {
  const [loading, setLoading] = React.useState(true);
  const [stats, setStats] = React.useState({
    pages: 0,
    messages: 0,
    comments: 0,
    scheduled: 0,
    replies: 0,
    plan: "free",
    pendingComments: 0,
  });
  const [activity, setActivity] = React.useState<any[]>([]);

  React.useEffect(() => {
    let mounted = true;
    const supabase = createClient();
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !mounted) return;

      const [pages, msgs, cmts, sched, logs, sub, pendingCmts] = await Promise.all([
        supabase.from("facebook_pages").select("*", { count: "exact", head: true }).eq("user_id", user.id),
        supabase.from("messages").select("*", { count: "exact", head: true }).eq("user_id", user.id),
        supabase.from("comments").select("*", { count: "exact", head: true }).eq("user_id", user.id),
        supabase.from("scheduled_posts").select("*", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "pending"),
        supabase.from("reply_logs").select("*", { count: "exact", head: true }).eq("user_id", user.id),
        supabase.from("subscriptions").select("plan,status").eq("user_id", user.id).maybeSingle(),
        supabase.from("comments_queue").select("*", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "pending"),
      ]);

      const { data: logsRows } = await supabase
        .from("activity_logs")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(8);

      if (!mounted) return;
      setStats({
        pages: pages.count ?? 0,
        messages: msgs.count ?? 0,
        comments: cmts.count ?? 0,
        scheduled: sched.count ?? 0,
        replies: logs.count ?? 0,
        plan: sub?.data?.plan ?? "free",
        pendingComments: pendingCmts.count ?? 0,
      });
      setActivity((logsRows as any[]) ?? []);
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <>
      <PageHeader
        title="Overview"
        description="A snapshot of your automation performance."
        actions={
          <Button asChild>
            <Link href="/dashboard/pages">
              <Plus className="h-4 w-4" /> Connect page
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Pages" value={stats.pages} icon={Facebook} delta="Connected Facebook pages" />
        <StatCard label="Messages" value={stats.messages} icon={MessageSquare} delta="Total handled" tone="success" />
        <StatCard label="Comments" value={stats.comments} icon={MessagesSquare} delta="Auto-replied" />
        <StatCard label="Scheduled" value={stats.scheduled} icon={CalendarClock} delta="Pending posts" tone="warning" />
        <StatCard label="AI Replies" value={stats.replies} icon={Sparkles} delta="All time" />
        <StatCard label="Plan" value={stats.plan.toUpperCase()} icon={Crown} delta="Manage in Billing" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <SectionCard
          title="Messages (last 7 days)"
          description="Real-time customer engagement"
          className="lg:col-span-2"
        >
          <MessagesChart />
        </SectionCard>
        <SectionCard
          title="Engagement by channel"
          description="Where your AI is most active"
        >
          <ChannelsChart />
        </SectionCard>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <SectionCard
          title="Automation health"
          description="Tokens, webhooks and AI mode"
        >
          <ul className="space-y-2 text-sm">
            <li className="flex items-center justify-between">
              <span>Connected pages</span>
              <span className="font-medium">{stats.pages}</span>
            </li>
            <li className="flex items-center justify-between">
              <span>Pending comments</span>
              <span className="font-medium">{stats.pendingComments ?? 0}</span>
            </li>
            <li className="flex items-center justify-between">
              <span>Plan</span>
              <span className="font-medium uppercase">{stats.plan}</span>
            </li>
          </ul>
          <Button asChild className="mt-4 w-full" variant="outline">
            <Link href="/dashboard/pages">Manage pages</Link>
          </Button>
        </SectionCard>

        <SectionCard
          title="Recent activity"
          description="What your AI did recently"
          className="lg:col-span-2"
          action={
            <Link
              href="/dashboard/activity"
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
            >
              View all <ArrowUpRight className="h-3 w-3" />
            </Link>
          }
        >
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : activity.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/30 py-10 text-center text-sm text-muted-foreground">
              <ActivityIcon className="mx-auto mb-2 h-8 w-8" />
              No recent activity yet
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {activity.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{a.action}</p>
                    {a.entity && (
                      <p className="truncate text-xs text-muted-foreground">{a.entity}</p>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {relativeTime(a.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Quick actions" description="Common tasks">
          <div className="grid grid-cols-2 gap-2">
            <Button asChild variant="outline">
              <Link href="/dashboard/products">
                <Plus className="h-4 w-4" /> Product
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/faq">
                <Plus className="h-4 w-4" /> FAQ
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/scheduler">
                <CalendarClock className="h-4 w-4" /> Schedule
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/ai-settings">
                <Sparkles className="h-4 w-4" /> AI Rules
              </Link>
            </Button>
          </div>
          <div className="mt-6 rounded-lg border border-border bg-card p-4">
            <Badge variant="success">Tip</Badge>
            <p className="mt-2 text-sm font-medium">Boost your conversion</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Adding FAQs and product catalog typically increases reply acceptance by 35%.
            </p>
          </div>
        </SectionCard>
      </div>
    </>
  );
}
