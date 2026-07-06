"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { DataTable, Pagination, SearchInput } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { formatDateTime } from "@/lib/utils";
import { Check, X } from "lucide-react";
import { toast } from "@/components/ui/toast";

type Tab = "log" | "queue";

export default function CommentsPage() {
  const [tab, setTab] = React.useState<Tab>("queue");
  return (
    <>
      <PageHeader
        title="Comments"
        description="All comments on your posts and how the AI responded."
        actions={
          <div className="inline-flex rounded-md border border-border p-1 text-sm">
            <button
              onClick={() => setTab("queue")}
              className={`rounded px-3 py-1 ${tab === "queue" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Approval queue
            </button>
            <button
              onClick={() => setTab("log")}
              className={`rounded px-3 py-1 ${tab === "log" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              All comments
            </button>
          </div>
        }
      />
      {tab === "queue" ? <QueueTable /> : <LogTable />}
    </>
  );
}

function LogTable() {
  const [rows, setRows] = React.useState<any[]>([]);
  const [count, setCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(20);
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const supabase = createClient();

  const load = React.useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("comments")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });
    if (search) q = q.or(`content.ilike.%${search}%,author_name.ilike.%${search}%`);
    q = q.range((page - 1) * pageSize, page * pageSize - 1);
    const { data, count } = await q;
    setRows(data ?? []);
    setCount(count ?? 0);
    setLoading(false);
  }, [supabase, page, pageSize, search]);

  React.useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <SearchInput
          placeholder="Search comments…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-44 sm:w-64"
        />
      </div>
      <SectionCard>
        <DataTable
          data={rows}
          loading={loading}
          empty="No comments yet."
          columns={[
            {
              key: "author",
              header: "Author",
              render: (r) => (
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarFallback>{(r.author_name || "?")[0]?.toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="truncate font-medium">{r.author_name || "Anonymous"}</span>
                </div>
              ),
            },
            { key: "content", header: "Comment", render: (r) => <span className="line-clamp-1">{r.content}</span> },
            {
              key: "status",
              header: "Status",
              render: (r) => (
                <Badge variant={r.status === "replied" ? "success" : r.status === "hidden" ? "secondary" : "warning"}>
                  {r.status}
                </Badge>
              ),
            },
            {
              key: "ai",
              header: "AI reply",
              render: (r) => (r.is_ai_replied ? <Badge variant="success">Replied</Badge> : null),
            },
            {
              key: "time",
              header: "Time",
              render: (r) => <span className="text-muted-foreground">{formatDateTime(r.created_at)}</span>,
            },
          ]}
        />
      </SectionCard>
      <div className="mt-4">
        <Pagination page={page} pageSize={pageSize} count={count} onPageChange={setPage} />
      </div>
    </>
  );
}

function QueueTable() {
  const [rows, setRows] = React.useState<any[]>([]);
  const [count, setCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(20);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("pending");
  const [loading, setLoading] = React.useState(true);
  const [preview, setPreview] = React.useState<any | null>(null);
  const supabase = createClient();

  const load = React.useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("comments_queue")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });
    if (status !== "all") q = q.eq("status", status);
    if (search) q = q.or(`content.ilike.%${search}%,author_name.ilike.%${search}%`);
    q = q.range((page - 1) * pageSize, page * pageSize - 1);
    const { data, count } = await q;
    setRows(data ?? []);
    setCount(count ?? 0);
    setLoading(false);
  }, [supabase, page, pageSize, search, status]);

  React.useEffect(() => {
    load();
  }, [load]);

  const approve = async (id: string) => {
    const res = await fetch(`/api/comments/${id}/approve`, { method: "POST" });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      return toast.error(j.error ?? "Failed");
    }
    toast.success("Reply sent.");
    load();
  };
  const reject = async (id: string) => {
    const res = await fetch(`/api/comments/${id}/reject`, { method: "POST" });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      return toast.error(j.error ?? "Failed");
    }
    toast.success("Marked as rejected.");
    load();
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap justify-end gap-2">
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="pending">Pending</option>
          <option value="sent">Sent</option>
          <option value="rejected">Rejected</option>
          <option value="all">All</option>
        </select>
        <SearchInput
          placeholder="Search…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-44 sm:w-64"
        />
      </div>
      <SectionCard>
        <DataTable
          data={rows}
          loading={loading}
          empty="No comments in this queue."
          columns={[
            {
              key: "author",
              header: "Author",
              render: (r) => (
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarFallback>{(r.author_name || "?")[0]?.toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="truncate font-medium">{r.author_name || "Anonymous"}</span>
                </div>
              ),
            },
            { key: "content", header: "Comment", render: (r) => <span className="line-clamp-1">{r.content}</span> },
            {
              key: "suggested",
              header: "AI suggested",
              render: (r) => (
                <button
                  onClick={() => setPreview(r)}
                  className="line-clamp-1 max-w-xs text-left text-primary hover:underline"
                >
                  {r.ai_suggested || "—"}
                </button>
              ),
            },
            {
              key: "conf",
              header: "Conf.",
              render: (r) =>
                r.confidence != null ? (
                  <Badge variant={Number(r.confidence) > 0.7 ? "success" : "warning"}>
                    {Number(r.confidence).toFixed(2)}
                  </Badge>
                ) : (
                  "—"
                ),
            },
            {
              key: "status",
              header: "Status",
              render: (r) => (
                <Badge
                  variant={
                    r.status === "sent"
                      ? "success"
                      : r.status === "rejected"
                        ? "destructive"
                        : "warning"
                  }
                >
                  {r.status}
                </Badge>
              ),
            },
            {
              key: "actions",
              header: "",
              render: (r) =>
                r.status === "pending" ? (
                  <div className="flex items-center justify-end gap-1">
                    <Button size="sm" onClick={() => approve(r.id)}>
                      <Check className="h-4 w-4" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => reject(r.id)}
                      className="text-destructive"
                    >
                      <X className="h-4 w-4" /> Reject
                    </Button>
                  </div>
                ) : null,
            },
          ]}
        />
      </SectionCard>
      <div className="mt-4">
        <Pagination page={page} pageSize={pageSize} count={count} onPageChange={setPage} />
      </div>

      <Modal
        open={!!preview}
        onOpenChange={(o) => !o && setPreview(null)}
        title="AI suggested reply"
        size="lg"
      >
        {preview && (
          <div className="space-y-3">
            <div>
              <p className="text-xs uppercase text-muted-foreground">Original comment</p>
              <p className="mt-1 rounded-md bg-muted p-3 text-sm">{preview.content}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">Suggested reply</p>
              <p className="mt-1 rounded-md bg-primary/10 p-3 text-sm">{preview.ai_suggested || "—"}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Confidence: {Number(preview.confidence ?? 0).toFixed(2)}
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
