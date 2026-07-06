"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, SectionCard, StatCard } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { DataTable, Pagination, SearchInput } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import {
  Plus,
  Pencil,
  Trash2,
  CalendarClock,
  Pause,
  Play,
  History,
  Save,
  Send,
} from "lucide-react";
import { toast } from "@/components/ui/toast";
import { formatDateTime, relativeTime } from "@/lib/utils";
import {
  describeRecurrence,
  nextRunAt,
} from "@/lib/automation/scheduler-shared";

type Post = {
  id: string;
  user_id: string;
  page_id: string | null;
  title: string | null;
  content: string;
  media_urls: string[];
  scheduled_at: string;
  status: "pending" | "published" | "failed" | "cancelled";
  error_message: string | null;
  published_at: string | null;
  recurrence: "one_time" | "daily" | "weekly" | "monthly";
  recurrence_days: number[] | null;
  recurrence_end: string | null;
  is_paused: boolean;
  is_draft: boolean;
  retry_count: number;
  max_retries: number;
  next_run_at: string | null;
  last_run_at: string | null;
  last_error: string | null;
  timezone: string;
  created_at: string;
};

type Form = {
  id?: string;
  title: string;
  content: string;
  page_id: string;
  scheduled_at: string;
  recurrence: Post["recurrence"];
  recurrence_days: number[];
  recurrence_end: string;
  is_draft: boolean;
  max_retries: number;
  timezone: string;
  timezone_tz: string; // UI-only
};

const EMPTY: Form = {
  title: "",
  content: "",
  page_id: "",
  scheduled_at: new Date(Date.now() + 3600_000).toISOString().slice(0, 16),
  recurrence: "one_time",
  recurrence_days: [],
  recurrence_end: "",
  is_draft: false,
  max_retries: 3,
  timezone: "UTC",
  timezone_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
};

const DAYS = [
  { v: 0, l: "Sun" },
  { v: 1, l: "Mon" },
  { v: 2, l: "Tue" },
  { v: 3, l: "Wed" },
  { v: 4, l: "Thu" },
  { v: 5, l: "Fri" },
  { v: 6, l: "Sat" },
];

export default function SchedulerPage() {
  const [data, setData] = React.useState<Post[]>([]);
  const [count, setCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(10);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState<string>("all");
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Post | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [pages, setPages] = React.useState<any[]>([]);
  const [form, setForm] = React.useState<Form>(EMPTY);
  const [historyOpen, setHistoryOpen] = React.useState<Post | null>(null);
  const [historyRows, setHistoryRows] = React.useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const supabase = createClient();

  const load = React.useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("scheduled_posts")
      .select("*, page:facebook_pages(page_name)", { count: "exact" })
      .order("scheduled_at", { ascending: true });
    if (status !== "all") q = q.eq("status", status);
    if (search) q = q.or(`title.ilike.%${search}%,content.ilike.%${search}%`);
    q = q.range((page - 1) * pageSize, page * pageSize - 1);
    const { data: rows, count: total } = await q;
    setData(((rows as any[]) ?? []) as Post[]);
    setCount(total ?? 0);
    setLoading(false);
  }, [supabase, page, pageSize, search, status]);

  React.useEffect(() => {
    load();
    (async () => {
      const { data } = await supabase
        .from("facebook_pages")
        .select("id, page_name");
      setPages((data as any[]) ?? []);
    })();
  }, [load, supabase]);

  const startAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY, page_id: pages[0]?.id ?? "" });
    setOpen(true);
  };

  const startEdit = (p: Post) => {
    setEditing(p);
    setForm({
      id: p.id,
      title: p.title ?? "",
      content: p.content,
      page_id: p.page_id ?? "",
      scheduled_at: (p.scheduled_at ?? "").slice(0, 16),
      recurrence: p.recurrence,
      recurrence_days: p.recurrence_days ?? [],
      recurrence_end: (p.recurrence_end ?? "").slice(0, 16),
      is_draft: p.is_draft,
      max_retries: p.max_retries ?? 3,
      timezone: p.timezone || "UTC",
      timezone_tz: p.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    });
    setOpen(true);
  };

  const removePost = async (id: string) => {
    if (!confirm("Delete this scheduled post?")) return;
    const { error } = await supabase.from("scheduled_posts").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Post deleted.");
    load();
  };

  const togglePause = async (p: Post) => {
    const { error } = await supabase
      .from("scheduled_posts")
      .update({ is_paused: !p.is_paused })
      .eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success(p.is_paused ? "Resumed." : "Paused.");
    load();
  };

  const submitPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const scheduledAt = new Date(form.scheduled_at);
      const nextRun =
        form.recurrence !== "one_time"
          ? nextRunAt(form.recurrence, scheduledAt, form.recurrence_days)
          : null;

      const payload = {
        title: form.title || null,
        content: form.content,
        page_id: form.page_id || null,
        scheduled_at: scheduledAt.toISOString(),
        status: form.is_draft ? "pending" : "pending",
        recurrence: form.recurrence,
        recurrence_days:
          form.recurrence === "weekly" ? form.recurrence_days : null,
        recurrence_end: form.recurrence_end
          ? new Date(form.recurrence_end).toISOString()
          : null,
        is_paused: false,
        is_draft: form.is_draft,
        max_retries: Number(form.max_retries) || 3,
        retry_count: 0,
        next_run_at: nextRun?.toISOString() ?? null,
        timezone: form.timezone || "UTC",
        last_error: null,
      };

      if (editing) {
        const { error } = await supabase
          .from("scheduled_posts")
          .update(payload)
          .eq("id", editing.id);
        if (error) throw error;
        toast.success(form.is_draft ? "Draft saved." : "Schedule updated.");
      } else {
        const { error } = await supabase
          .from("scheduled_posts")
          .insert({ ...payload, user_id: user.id });
        if (error) throw error;
        toast.success(form.is_draft ? "Draft saved." : "Post scheduled.");
      }
      setOpen(false);
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openHistory = async (p: Post) => {
    setHistoryOpen(p);
    setHistoryRows([]);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/scheduler/history/${p.id}`);
      const json = await res.json();
      setHistoryRows((json.data as any[]) ?? []);
    } catch {
      toast.error("Failed to load history");
    } finally {
      setHistoryLoading(false);
    }
  };

  const stats = React.useMemo(() => {
    const pending = data.filter((p) => p.status === "pending").length;
    const published = data.filter((p) => p.status === "published").length;
    const failed = data.filter((p) => p.status === "failed").length;
    const drafts = data.filter((p) => p.is_draft).length;
    return { pending, published, failed, drafts };
  }, [data]);

  return (
    <>
      <PageHeader
        title="Auto Post Scheduler"
        description="Schedule posts in advance or set recurring campaigns. SellMind publishes them at the right time."
        actions={
          <>
            <Select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="w-36"
            >
              <option value="all">All status</option>
              <option value="pending">Pending</option>
              <option value="published">Published</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
            <SearchInput
              placeholder="Search posts…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-44 sm:w-64"
            />
            <Button onClick={startAdd}>
              <Plus className="h-4 w-4" /> New post
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <StatCard label="Pending" value={stats.pending} icon={CalendarClock} />
        <StatCard
          label="Published"
          value={stats.published}
          icon={Send}
          tone="success"
        />
        <StatCard
          label="Failed"
          value={stats.failed}
          icon={CalendarClock}
          tone="warning"
        />
        <StatCard label="Drafts" value={stats.drafts} icon={Save} />
      </div>

      <SectionCard>
        <DataTable
          data={data}
          loading={loading}
          empty="No posts scheduled."
          columns={[
            {
              key: "title",
              header: "Post",
              render: (row) => (
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {row.title || row.content.slice(0, 60)}
                  </p>
                  <p className="line-clamp-1 text-xs text-muted-foreground">
                    {row.content}
                  </p>
                  <p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                    {(row as any).page?.page_name ?? "—"} ·{" "}
                    {describeRecurrence(row)}
                    {row.timezone ? ` · ${row.timezone}` : ""}
                  </p>
                </div>
              ),
            },
            {
              key: "scheduled",
              header: "When",
              render: (row) => (
                <div>
                  <p className="text-sm">
                    {row.recurrence === "one_time"
                      ? formatDateTime(row.scheduled_at)
                      : formatDateTime(row.next_run_at ?? row.scheduled_at)}
                  </p>
                  {row.last_run_at && (
                    <p className="text-xs text-muted-foreground">
                      Last: {relativeTime(row.last_run_at)}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: "status",
              header: "Status",
              render: (row) => (
                <div className="flex flex-col gap-1">
                  <Badge
                    variant={
                      row.status === "published"
                        ? "success"
                        : row.status === "failed"
                          ? "destructive"
                          : row.status === "cancelled"
                            ? "secondary"
                            : "warning"
                    }
                  >
                    {row.status}
                  </Badge>
                  {row.is_paused && (
                    <Badge variant="secondary">
                      <Pause className="mr-1 h-3 w-3" /> Paused
                    </Badge>
                  )}
                  {row.is_draft && <Badge variant="secondary">Draft</Badge>}
                  {(row.retry_count ?? 0) > 0 &&
                    row.status === "pending" && (
                      <Badge variant="warning">
                        Retry {row.retry_count}/{row.max_retries}
                      </Badge>
                    )}
                </div>
              ),
            },
            {
              key: "actions",
              header: "",
              render: (row) => (
                <div className="flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openHistory(row)}
                    title="Publishing history"
                  >
                    <History className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => togglePause(row)}
                    title={row.is_paused ? "Resume" : "Pause"}
                  >
                    {row.is_paused ? (
                      <Play className="h-4 w-4 text-success" />
                    ) : (
                      <Pause className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => startEdit(row)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => removePost(row.id)}
                    className="text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </SectionCard>
      <div className="mt-4">
        <Pagination
          page={page}
          pageSize={pageSize}
          count={count}
          onPageChange={setPage}
        />
      </div>

      <Modal
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Edit scheduled post" : "New scheduled post"}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              form="sched-form"
              type="submit"
              variant={form.is_draft ? "outline" : "default"}
              loading={submitting}
              onClick={(e) => {
                if (!form.is_draft) return;
                // For "Save draft" we still want is_draft=true; submit handler respects it.
              }}
            >
              {form.is_draft
                ? editing
                  ? "Save draft"
                  : "Save draft"
                : editing
                  ? "Save"
                  : "Schedule"}
            </Button>
          </>
        }
      >
        <form id="sched-form" onSubmit={submitPost} className="space-y-4">
          <div>
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="mt-1"
              placeholder="Internal name"
            />
          </div>
          <div>
            <Label htmlFor="content">Content *</Label>
            <Textarea
              id="content"
              required
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="mt-1 min-h-[100px]"
              placeholder="What do you want to publish?"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="page_id">Page</Label>
              <Select
                id="page_id"
                value={form.page_id}
                onChange={(e) => setForm({ ...form, page_id: e.target.value })}
                className="mt-1"
              >
                <option value="">— None —</option>
                {pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.page_name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="scheduled_at">Scheduled at *</Label>
              <Input
                id="scheduled_at"
                type="datetime-local"
                required
                value={form.scheduled_at}
                onChange={(e) =>
                  setForm({ ...form, scheduled_at: e.target.value })
                }
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="recurrence">Recurrence</Label>
              <Select
                id="recurrence"
                value={form.recurrence}
                onChange={(e) =>
                  setForm({
                    ...form,
                    recurrence: e.target.value as Form["recurrence"],
                  })
                }
                className="mt-1"
              >
                <option value="one_time">One time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="timezone">Timezone</Label>
              <Select
                id="timezone"
                value={form.timezone}
                onChange={(e) =>
                  setForm({ ...form, timezone: e.target.value })
                }
                className="mt-1"
              >
                <option value="UTC">UTC</option>
                <option value="Asia/Dhaka">Asia/Dhaka</option>
                <option value="America/New_York">America/New_York</option>
                <option value="America/Los_Angeles">America/Los_Angeles</option>
                <option value="Europe/London">Europe/London</option>
                <option value="Asia/Kolkata">Asia/Kolkata</option>
                <option value="Asia/Singapore">Asia/Singapore</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="max_retries">Max retries</Label>
              <Input
                id="max_retries"
                type="number"
                min={0}
                max={10}
                value={form.max_retries}
                onChange={(e) =>
                  setForm({ ...form, max_retries: Number(e.target.value) })
                }
                className="mt-1"
              />
            </div>
          </div>

          {form.recurrence === "weekly" && (
            <div>
              <Label>Repeat on</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {DAYS.map((d) => {
                  const on = form.recurrence_days.includes(d.v);
                  return (
                    <button
                      key={d.v}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          recurrence_days: on
                            ? form.recurrence_days.filter((x) => x !== d.v)
                            : [...form.recurrence_days, d.v].sort(),
                        })
                      }
                      className={`rounded-md border px-3 py-1 text-sm transition-colors ${
                        on
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {d.l}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {form.recurrence !== "one_time" && (
            <div>
              <Label htmlFor="recurrence_end">End recurrence (optional)</Label>
              <Input
                id="recurrence_end"
                type="datetime-local"
                value={form.recurrence_end}
                onChange={(e) =>
                  setForm({ ...form, recurrence_end: e.target.value })
                }
                className="mt-1"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_draft}
              onChange={(e) =>
                setForm({ ...form, is_draft: e.target.checked })
              }
            />
            Save as draft — don't publish yet
          </label>
        </form>
      </Modal>

      <Modal
        open={!!historyOpen}
        onOpenChange={(o) => !o && setHistoryOpen(null)}
        title="Publishing history"
        description={
          historyOpen
            ? `${historyOpen.title ?? historyOpen.content.slice(0, 60)}`
            : ""
        }
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setHistoryOpen(null)}>
            Close
          </Button>
        }
      >
        {historyLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Loading…
          </p>
        ) : historyRows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No publishing attempts yet.
          </p>
        ) : (
          <div className="max-h-96 overflow-auto rounded-md border border-border">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-left">
                <tr>
                  <th className="px-3 py-2">When</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Detail</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-3 py-1 align-top">
                      {formatDateTime(r.published_at)}
                    </td>
                    <td className="px-3 py-1 align-top">
                      <Badge
                        variant={
                          r.status === "published" ? "success" : "destructive"
                        }
                      >
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-1 align-top text-muted-foreground">
                      {r.error ?? r.response?.id ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </>
  );
}
