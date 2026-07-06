"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PageHeader, SectionCard, StatCard } from "@/components/dashboard/page-header";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { DataTable, Pagination, SearchInput } from "@/components/ui/table";
import { Plus, Power, PowerOff, RefreshCw, Trash2, Facebook, Link2, ShieldCheck, ShieldAlert } from "lucide-react";
import { formatDate, relativeTime } from "@/lib/utils";

type Row = {
  id: string;
  page_id: string;
  page_name: string;
  page_avatar: string | null;
  ai_enabled: boolean;
  auto_reply_messages: boolean;
  auto_reply_comments: boolean;
  webhook_verified: boolean;
  token_expires_at: string | null;
  comments_auto_mode: string;
  comments_cooldown_seconds: number;
  spam_filter_enabled: boolean;
};

export default function PagesPage() {
  const [rows, setRows] = React.useState<Row[]>([]);
  const [count, setCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(10);
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [editing, setEditing] = React.useState<Row | null>(null);
  const [showConnect, setShowConnect] = React.useState(false);
  const supabase = createClient();

  const load = React.useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("facebook_pages")
      .select("*", { count: "exact" })
      .order("connected_at", { ascending: false });
    if (search) q = q.ilike("page_name", `%${search}%`);
    q = q.range((page - 1) * pageSize, page * pageSize - 1);
    const { data, count: total } = await q;
    setRows((data as Row[]) ?? []);
    setCount(total ?? 0);
    setLoading(false);
  }, [supabase, page, pageSize, search]);

  React.useEffect(() => {
    load();
  }, [load]);

  const aiCount = rows.filter((r) => r.ai_enabled).length;
  const verifiedCount = rows.filter((r) => r.webhook_verified).length;
  const expiringCount = rows.filter((r) => {
    if (!r.token_expires_at) return false;
    return new Date(r.token_expires_at).getTime() - Date.now() < 7 * 24 * 3600 * 1000;
  }).length;

  const onConnect = () => {
    setShowConnect(true);
  };

  const onDisconnect = async (row: Row) => {
    if (!confirm(`Disconnect "${row.page_name}"?`)) return;
    const res = await fetch(`/api/facebook/pages/${row.id}/disconnect`, { method: "POST" });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      return toast.error(j.error ?? "Failed to disconnect");
    }
    toast.success("Page disconnected.");
    load();
  };

  const onRefresh = async (row: Row) => {
    toast.promise(
      fetch(`/api/facebook/pages/${row.id}/refresh`, { method: "POST" }).then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed to refresh");
        return j;
      }),
      { loading: "Refreshing token…", success: "Token refreshed.", error: (e) => e.message },
    );
    load();
  };

  const onSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const payload: any = {
      ai_enabled: editing.ai_enabled,
      auto_reply_messages: editing.auto_reply_messages,
      auto_reply_comments: editing.auto_reply_comments,
      comments_auto_mode: editing.comments_auto_mode,
      comments_cooldown_seconds: Number(editing.comments_cooldown_seconds) || 0,
      spam_filter_enabled: editing.spam_filter_enabled,
    };
    const { error } = await supabase
      .from("facebook_pages")
      .update(payload)
      .eq("id", editing.id);
    if (error) return toast.error(error.message);
    toast.success("Page settings saved.");
    setEditing(null);
    load();
  };

  return (
    <>
      <PageHeader
        title="Facebook Pages"
        description="Connect and manage the Facebook pages you sell from."
        actions={
          <>
            <SearchInput
              placeholder="Search pages…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-44 sm:w-64"
            />
            <Button onClick={onConnect}>
              <Plus className="h-4 w-4" /> Connect Facebook
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Connected" value={rows.length} icon={Facebook} delta="Total pages" />
        <StatCard label="AI enabled" value={aiCount} icon={Power} delta="Active automation" tone="success" />
        <StatCard label="Webhooks" value={verifiedCount} icon={ShieldCheck} delta={`${expiringCount} expiring soon`} />
      </div>

      <SectionCard>
        <DataTable
          data={rows}
          loading={loading}
          empty="No pages connected. Click 'Connect Facebook' to add one."
          columns={[
            {
              key: "page",
              header: "Page",
              render: (r) => (
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-primary/15 text-primary font-semibold">
                    {r.page_avatar ? (
                      <img src={r.page_avatar} alt="" className="h-9 w-9 object-cover" />
                    ) : (
                      (r.page_name?.[0] ?? "?").toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.page_name}</p>
                    <p className="truncate text-xs text-muted-foreground">ID: {r.page_id}</p>
                  </div>
                </div>
              ),
            },
            {
              key: "status",
              header: "Status",
              render: (r) => (
                <div className="flex flex-wrap gap-1">
                  {r.ai_enabled ? (
                    <Badge variant="success">AI on</Badge>
                  ) : (
                    <Badge>AI off</Badge>
                  )}
                  {r.webhook_verified ? (
                    <Badge variant="default">Webhook</Badge>
                  ) : (
                    <Badge variant="warning">No webhook</Badge>
                  )}
                  {r.token_expires_at &&
                    new Date(r.token_expires_at).getTime() - Date.now() < 7 * 24 * 3600 * 1000 && (
                      <Badge variant="warning">Token expires soon</Badge>
                    )}
                </div>
              ),
            },
            {
              key: "rules",
              header: "Rules",
              render: (r) => (
                <div className="flex flex-wrap gap-1 text-xs">
                  {r.auto_reply_messages && <Badge variant="secondary">DM</Badge>}
                  {r.auto_reply_comments && <Badge variant="secondary">Comments</Badge>}
                  <Badge variant="outline">
                    {r.comments_auto_mode ?? "auto"}
                  </Badge>
                </div>
              ),
            },
            {
              key: "expiry",
              header: "Token",
              render: (r) => (
                <span className="text-muted-foreground text-xs">
                  {r.token_expires_at ? formatDate(r.token_expires_at) : "—"}
                </span>
              ),
            },
            {
              key: "actions",
              header: "",
              render: (r) => (
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(r)}>
                    Settings
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onRefresh(r)}
                    title="Refresh token"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onDisconnect(r)}
                    className="text-destructive hover:bg-destructive/10"
                    title="Disconnect"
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
        <Pagination page={page} pageSize={pageSize} count={count} onPageChange={setPage} />
      </div>

      {/* Connect modal */}
      <Modal
        open={showConnect}
        onOpenChange={setShowConnect}
        title="Connect Facebook Pages"
        description="Connect your Facebook account so SellMind can post, reply, and listen for messages and comments on your behalf."
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setShowConnect(false)}>
            Cancel
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="rounded-lg border border-border p-4">
            <h4 className="font-semibold">What you'll grant</h4>
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
              <li>• pages_show_list — see the pages you manage.</li>
              <li>• pages_messaging — reply to Messenger DMs.</li>
              <li>• pages_read_engagement — reply to post comments.</li>
              <li>• pages_manage_metadata — manage webhook subscriptions.</li>
            </ul>
          </div>
          <p className="text-sm text-muted-foreground">
            After authorizing, you'll be returned to your dashboard and any pages
            you administer will appear here within a few seconds.
          </p>
          <Button asChild className="w-full" size="lg">
            <a href="/api/facebook/oauth/start">
              <Link2 className="h-4 w-4" /> Continue with Facebook
            </a>
          </Button>
        </div>
      </Modal>

      {/* Edit settings modal */}
      <Modal
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title={`Settings — ${editing?.page_name ?? ""}`}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button form="page-settings-form" type="submit">
              Save
            </Button>
          </>
        }
      >
        {editing && (
          <form id="page-settings-form" onSubmit={onSaveSettings} className="space-y-4">
            <label className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="font-medium">AI enabled</p>
                <p className="text-xs text-muted-foreground">Master switch for automation on this page.</p>
              </div>
              <Switch
                checked={editing.ai_enabled}
                onChange={(v) => setEditing({ ...editing, ai_enabled: v })}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-center justify-between rounded-lg border border-border p-3">
                <span className="text-sm font-medium">Auto-reply Messenger</span>
                <Switch
                  checked={editing.auto_reply_messages}
                  onChange={(v) => setEditing({ ...editing, auto_reply_messages: v })}
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-border p-3">
                <span className="text-sm font-medium">Auto-reply Comments</span>
                <Switch
                  checked={editing.auto_reply_comments}
                  onChange={(v) => setEditing({ ...editing, auto_reply_comments: v })}
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-border p-3">
                <span className="text-sm font-medium">Spam filter</span>
                <Switch
                  checked={editing.spam_filter_enabled}
                  onChange={(v) => setEditing({ ...editing, spam_filter_enabled: v })}
                />
              </label>
              <div className="rounded-lg border border-border p-3">
                <Label htmlFor="mode">Comment mode</Label>
                <Select
                  id="mode"
                  value={editing.comments_auto_mode}
                  onChange={(e) => setEditing({ ...editing, comments_auto_mode: e.target.value })}
                  className="mt-1"
                >
                  <option value="auto">Auto — send immediately</option>
                  <option value="manual">Manual — approval queue</option>
                </Select>
              </div>
              <div className="rounded-lg border border-border p-3 sm:col-span-2">
                <Label htmlFor="cd">Cooldown (seconds between auto replies)</Label>
                <Input
                  id="cd"
                  type="number"
                  min={0}
                  value={editing.comments_cooldown_seconds}
                  onChange={(e) =>
                    setEditing({ ...editing, comments_cooldown_seconds: Number(e.target.value) })
                  }
                  className="mt-1"
                />
              </div>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
