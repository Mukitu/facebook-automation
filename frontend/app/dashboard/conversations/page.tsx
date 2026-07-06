"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { DataTable, Pagination, SearchInput } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MessageSquare, Send, UserCheck } from "lucide-react";
import { formatDateTime, relativeTime } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { generate } from "@/lib/automation/context";
import {
  buildSystemPrompt,
  loadAiSettings,
  loadKnowledge,
} from "@/lib/automation/prompt";

export default function ConversationsPage() {
  const [rows, setRows] = React.useState<any[]>([]);
  const [count, setCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(20);
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState<any | null>(null);
  const [history, setHistory] = React.useState<any[]>([]);
  const [reply, setReply] = React.useState("");
  const [aiSuggesting, setAiSuggesting] = React.useState(false);
  const [handoffMode, setHandoffMode] = React.useState(false);
  const supabase = createClient();

  const load = React.useCallback(async () => {
    setLoading(true);
    const { data, count } = await supabase
      .from("messages")
      .select("user_id, page_id, sender_id, sender_name, content, direction, is_ai_generated, created_at, page:facebook_pages(page_name)", { count: "exact" })
      .order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);
    setRows(data ?? []);
    setCount(count ?? 0);
    setLoading(false);
  }, [supabase, page, pageSize]);

  React.useEffect(() => {
    load();
  }, [load]);

  const openThread = async (row: any) => {
    setOpen(row);
    setReply("");
    setHandoffMode(false);
    const { data } = await supabase
      .from("conversations")
      .select("role,content,created_at")
      .eq("user_id", row.user_id)
      .eq("page_id", row.page_id)
      .eq("sender_id", row.sender_id)
      .order("created_at", { ascending: true })
      .limit(50);
    setHistory((data as any[]) ?? []);
  };

  const suggest = async () => {
    if (!open) return;
    setAiSuggesting(true);
    try {
      const settings = await loadAiSettings(supabase, open.user_id);
      const knowledge = await loadKnowledge(supabase, open.user_id);
      const out = await generate({
        systemPrompt: buildSystemPrompt(settings, knowledge),
        userMessage: history.map((h) => `${h.role}: ${h.content}`).slice(-6).join("\n"),
        history: [],
      });
      setReply(out.text.trim());
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAiSuggesting(false);
    }
  };

  const sendHumanReply = async () => {
    if (!open || !reply.trim()) return;
    const res = await fetch("/api/conversations/reply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        page_id: open.page_id,
        sender_id: open.sender_id,
        text: reply,
        handoff: handoffMode,
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(j.error ?? "Failed");
    toast.success("Reply sent.");
    setOpen(null);
  };

  const filtered = rows.filter((r) =>
    search
      ? `${r.content} ${r.sender_name ?? ""}`.toLowerCase().includes(search.toLowerCase())
      : true,
  );

  return (
    <>
      <PageHeader
        title="Conversations"
        description="Messenger threads with your customers — review and step in when needed."
        actions={
          <SearchInput
            placeholder="Search conversations…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-44 sm:w-64"
          />
        }
      />
      <SectionCard>
        <DataTable
          data={filtered}
          loading={loading}
          empty="No conversations yet."
          columns={[
            {
              key: "sender",
              header: "From",
              render: (r) => (
                <button
                  onClick={() => openThread(r)}
                  className="flex items-center gap-3 text-left hover:underline"
                >
                  <Avatar>
                    <AvatarFallback>{(r.sender_name || r.sender_id || "?")[0]?.toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-medium">{r.sender_name || r.sender_id}</p>
                    <p className="truncate text-xs text-muted-foreground">{(r as any).page?.page_name ?? ""}</p>
                  </div>
                </button>
              ),
            },
            {
              key: "message",
              header: "Last message",
              render: (r) => (
                <div className="flex flex-col">
                  <span className="line-clamp-1">{r.content}</span>
                  <span className="text-xs text-muted-foreground">{relativeTime(r.created_at)}</span>
                </div>
              ),
            },
            {
              key: "direction",
              header: "Direction",
              render: (r) => (
                <Badge variant={r.direction === "inbound" ? "secondary" : "default"}>
                  {r.direction}
                </Badge>
              ),
            },
            {
              key: "ai",
              header: "AI",
              render: (r) => (r.is_ai_generated ? <Badge variant="success">AI</Badge> : null),
            },
          ]}
        />
      </SectionCard>
      <div className="mt-4">
        <Pagination page={page} pageSize={pageSize} count={count} onPageChange={setPage} />
      </div>

      <Modal
        open={!!open}
        onOpenChange={(o) => !o && setOpen(null)}
        title={open ? `${open.sender_name || open.sender_id}` : ""}
        description={open?.sender_id ? `Sender ID: ${open.sender_id}` : undefined}
        size="xl"
        footer={
          open && (
            <>
              <label className="mr-auto inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={handoffMode}
                  onChange={(e) => setHandoffMode(e.target.checked)}
                />
                Mark as human handoff
              </label>
              <Button variant="outline" onClick={() => setOpen(null)}>
                Close
              </Button>
              <Button onClick={sendHumanReply}>
                <Send className="h-4 w-4" /> Send reply
              </Button>
            </>
          )
        }
      >
        {open && (
          <div className="space-y-3">
            <div className="max-h-80 space-y-2 overflow-y-auto rounded-md bg-muted/30 p-3 scrollbar-thin">
              {history.map((h, i) => (
                <div
                  key={i}
                  className={`flex ${h.role === "user" ? "justify-start" : "justify-end"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                      h.role === "user"
                        ? "bg-card border border-border"
                        : "bg-primary text-primary-foreground"
                    }`}
                  >
                    <p>{h.content}</p>
                    <p className="mt-1 text-[10px] opacity-60">
                      {formatDateTime(h.created_at)}
                    </p>
                  </div>
                </div>
              ))}
              {history.length === 0 && (
                <p className="text-center text-xs text-muted-foreground">No history.</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground">
                Reply
              </label>
              <Textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Type a reply or click 'AI suggest'…"
                className="mt-1"
              />
              <div className="mt-2 flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={suggest}
                  loading={aiSuggesting}
                >
                  <MessageSquare className="h-4 w-4" /> AI suggest
                </Button>
                <p className="text-xs text-muted-foreground">
                  Messages go out as human; not via the AI bot.
                </p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
