"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, SectionCard, StatCard } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Modal } from "@/components/ui/modal";
import { DataTable, Pagination, SearchInput } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Pencil,
  Trash2,
  Upload,
  Ship,
  RefreshCw,
  CreditCard,
  Building2,
  Clock,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { toast } from "@/components/ui/toast";
import { saveBusinessPolicy } from "@/lib/automation/policies";

type Knowledge = {
  id: string;
  user_id: string;
  title: string;
  content: string;
  source: string;
  tags: string[];
  is_active: boolean;
  category: string;
  priority: number;
  created_at: string;
  updated_at: string;
};

type Form = {
  id?: string;
  title: string;
  content: string;
  category: string;
  priority: number;
  is_active: boolean;
  source: string;
  tags_text: string;
};

const RESERVED = [
  { id: "store_info", name: "Store information", icon: Building2, desc: "About your business, address, contact" },
  { id: "shipping", name: "Shipping policy", icon: Ship, desc: "Delivery areas, times, fees" },
  { id: "returns", name: "Return policy", icon: RefreshCw, desc: "Return window, conditions" },
  { id: "payments", name: "Payment methods", icon: CreditCard, desc: "Accepted payment options" },
  { id: "business_hours", name: "Business hours", icon: Clock, desc: "When you're open and offline messages" },
];

const EMPTY: Form = {
  title: "",
  content: "",
  category: "custom",
  priority: 0,
  is_active: true,
  source: "manual",
  tags_text: "",
};

export default function KnowledgePage() {
  const [data, setData] = React.useState<Knowledge[]>([]);
  const [count, setCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(10);
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState<string>("all");
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Knowledge | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [form, setForm] = React.useState<Form>(EMPTY);
  const [policyOpen, setPolicyOpen] = React.useState<string | null>(null);
  const [policy, setPolicy] = React.useState({
    store_name: "",
    store_address: "",
    store_email: "",
    shipping: "",
    returns: "",
    payments: "",
    business_hours: "",
  });
  const [policySaving, setPolicySaving] = React.useState(false);
  const supabase = createClient();

  const load = React.useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("knowledge")
      .select("*", { count: "exact" })
      .order("priority", { ascending: false })
      .order("created_at", { ascending: false });
    if (category !== "all") q = q.eq("category", category);
    if (search) {
      q = q.or(`title.ilike.%${search}%,content.ilike.%${search}%`);
    }
    q = q.range((page - 1) * pageSize, page * pageSize - 1);
    const { data: rows, count: total } = await q;
    setData((rows as Knowledge[]) ?? []);
    setCount(total ?? 0);
    setLoading(false);
  }, [supabase, page, pageSize, search, category]);

  React.useEffect(() => {
    load();
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: rows } = await supabase
        .from("knowledge")
        .select("category,content")
        .eq("user_id", user.id)
        .in("category", [
          "store_info",
          "shipping",
          "returns",
          "payments",
          "business_hours",
        ]);
      const map: Record<string, string> = {};
      (rows ?? []).forEach((r: any) => {
        map[r.category] = r.content;
      });
      try {
        const parsed = JSON.parse(map.store_info || "{}");
        setPolicy((p) => ({
          ...p,
          store_name: parsed.name ?? "",
          store_address: parsed.address ?? "",
          store_email: parsed.email ?? "",
        }));
      } catch { /* noop */ }
      setPolicy((p) => ({
        ...p,
        shipping: map.shipping ?? "",
        returns: map.returns ?? "",
        payments: map.payments ?? "",
        business_hours: map.business_hours ?? "",
      }));
    })();
  }, [load, supabase]);

  const onAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY });
    setOpen(true);
  };

  const onEdit = (k: Knowledge) => {
    setEditing(k);
    setForm({
      id: k.id,
      title: k.title,
      content: k.content,
      category: k.category,
      priority: k.priority,
      is_active: k.is_active,
      source: k.source,
      tags_text: (k.tags ?? []).join(", "),
    });
    setOpen(true);
  };

  const onDelete = async (k: Knowledge) => {
    if (!confirm(`Delete "${k.title}"?`)) return;
    const { error } = await supabase.from("knowledge").delete().eq("id", k.id);
    if (error) return toast.error(error.message);
    toast.success("Deleted.");
    load();
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const payload = {
        title: form.title,
        content: form.content,
        category: form.category,
        priority: Number(form.priority) || 0,
        is_active: form.is_active,
        source: form.source,
        tags: form.tags_text
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      };

      if (editing) {
        const { error } = await supabase
          .from("knowledge")
          .update(payload)
          .eq("id", editing.id);
        if (error) throw error;
        toast.success("Updated.");
      } else {
        const { error } = await supabase
          .from("knowledge")
          .insert({ ...payload, user_id: user.id });
        if (error) throw error;
        toast.success("Created.");
      }
      setOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const onPolicySave = async () => {
    setPolicySaving(true);
    try {
      await saveBusinessPolicy(supabase, policyOpen!, {
        store_info: policyOpen === "store_info"
          ? {
              name: policy.store_name,
              address: policy.store_address,
              email: policy.store_email,
            }
          : undefined,
        shipping: policy.shipping,
        returns: policy.returns,
        payments: policy.payments,
        business_hours: policy.business_hours,
      });
      toast.success(`${policyOpen} saved.`);
      setPolicyOpen(null);
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setPolicySaving(false);
    }
  };

  const activeCount = data.filter((d) => d.is_active).length;

  return (
    <>
      <PageHeader
        title="Knowledge Engine"
        description="Train SellMind on your business. AI always searches here before generating a reply."
        actions={
          <Button onClick={onAdd}>
            <Plus className="h-4 w-4" /> Add knowledge
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Knowledge entries"
          value={count}
          icon={BookOpen}
          delta={`${activeCount} active`}
        />
        <StatCard
          label="Policies"
          value={RESERVED.length}
          icon={Sparkles}
          delta="Always-on priority context"
          tone="success"
        />
        <StatCard
          label="Categories"
          value={new Set(data.map((d) => d.category)).size + RESERVED.length}
          icon={BookOpen}
          delta="Topics covered"
        />
      </div>

      <SectionCard
        title="Priority policies"
        description="These are always loaded into every AI prompt. The AI searches them before generating replies."
      >
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {RESERVED.map((p) => {
            const Icon = p.icon;
            const entry = data.find((d) => d.category === p.id);
            return (
              <button
                key={p.id}
                onClick={() => setPolicyOpen(p.id)}
                className="flex items-start gap-3 rounded-lg border border-border p-4 text-left transition-colors hover:bg-muted"
              >
                <div className="grid h-9 w-9 place-items-center rounded-md bg-primary/15 text-primary">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{p.name}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{p.desc}</p>
                  {entry ? (
                    <Badge variant="success" className="mt-2">
                      Configured
                    </Badge>
                  ) : (
                    <Badge variant="warning" className="mt-2">
                      Not set
                    </Badge>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </SectionCard>

      <div className="mt-6 mb-4 flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search knowledge…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-44 sm:w-64"
        />
        <Select
          value={category}
          onChange={(e) => { setCategory(e.target.value); setPage(1); }}
          className="w-40"
        >
          <option value="all">All categories</option>
          <option value="custom">Custom</option>
          {RESERVED.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </div>

      <SectionCard>
        <DataTable
          data={data}
          loading={loading}
          empty="No knowledge entries yet."
          columns={[
            {
              key: "title",
              header: "Title",
              render: (row) => (
                <div className="min-w-0">
                  <p className="truncate font-medium">{row.title}</p>
                  <p className="line-clamp-1 text-xs text-muted-foreground">{row.content}</p>
                </div>
              ),
            },
            {
              key: "category",
              header: "Category",
              render: (row) => <Badge variant="secondary">{row.category}</Badge>,
            },
            {
              key: "priority",
              header: "Priority",
              render: (row) => row.priority,
            },
            {
              key: "status",
              header: "Status",
              render: (row) => (
                <Badge variant={row.is_active ? "success" : "secondary"}>
                  {row.is_active ? "Active" : "Inactive"}
                </Badge>
              ),
            },
            {
              key: "actions",
              header: "",
              render: (row) => (
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="icon" onClick={() => onEdit(row)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onDelete(row)}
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
        <Pagination page={page} pageSize={pageSize} count={count} onPageChange={setPage} />
      </div>

      <Modal
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Edit knowledge entry" : "New knowledge entry"}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button form="knowledge-form" type="submit" loading={submitting}>
              {editing ? "Save" : "Create"}
            </Button>
          </>
        }
      >
        <form id="knowledge-form" onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <Label htmlFor="title">Title *</Label>
              <Input
                id="title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="category">Category</Label>
              <Select
                id="category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1"
              >
                <option value="custom">Custom</option>
                {RESERVED.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="content">Content *</Label>
            <Textarea
              id="content"
              required
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="mt-1 min-h-[180px]"
              placeholder="Anything SellMind should know. The AI searches this on every reply."
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="priority">Priority</Label>
              <Input
                id="priority"
                type="number"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="source">Source</Label>
              <Select
                id="source"
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
                className="mt-1"
              >
                <option value="manual">Manual</option>
                <option value="url">URL</option>
                <option value="file">File</option>
              </Select>
            </div>
            <label className="flex items-end gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Active — used by AI
            </label>
          </div>
          <div>
            <Label htmlFor="tags">Tags (comma separated)</Label>
            <Input
              id="tags"
              value={form.tags_text}
              onChange={(e) => setForm({ ...form, tags_text: e.target.value })}
              className="mt-1"
            />
          </div>
        </form>
      </Modal>

      <Modal
        open={!!policyOpen}
        onOpenChange={(o) => !o && setPolicyOpen(null)}
        title={RESERVED.find((r) => r.id === policyOpen)?.name ?? ""}
        description={RESERVED.find((r) => r.id === policyOpen)?.desc}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setPolicyOpen(null)}>
              Cancel
            </Button>
            <Button onClick={onPolicySave} loading={policySaving}>
              Save policy
            </Button>
          </>
        }
      >
        {policyOpen === "store_info" && (
          <div className="space-y-3">
            <div>
              <Label>Store name</Label>
              <Input
                value={policy.store_name}
                onChange={(e) => setPolicy({ ...policy, store_name: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Address</Label>
              <Textarea
                value={policy.store_address}
                onChange={(e) => setPolicy({ ...policy, store_address: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Contact email</Label>
              <Input
                value={policy.store_email}
                onChange={(e) => setPolicy({ ...policy, store_email: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>
        )}
        {policyOpen === "shipping" && (
          <div>
            <Label>Shipping policy</Label>
            <Textarea
              value={policy.shipping}
              onChange={(e) => setPolicy({ ...policy, shipping: e.target.value })}
              placeholder="Where you ship, fees, ETA…"
              className="mt-1 min-h-[150px]"
            />
          </div>
        )}
        {policyOpen === "returns" && (
          <div>
            <Label>Return policy</Label>
            <Textarea
              value={policy.returns}
              onChange={(e) => setPolicy({ ...policy, returns: e.target.value })}
              placeholder="Return window, conditions…"
              className="mt-1 min-h-[150px]"
            />
          </div>
        )}
        {policyOpen === "payments" && (
          <div>
            <Label>Accepted payment methods</Label>
            <Textarea
              value={policy.payments}
              onChange={(e) => setPolicy({ ...policy, payments: e.target.value })}
              placeholder="bKash, Nagad, cards, COD…"
              className="mt-1 min-h-[150px]"
            />
          </div>
        )}
        {policyOpen === "business_hours" && (
          <div>
            <Label>Business hours (free-form)</Label>
            <Textarea
              value={policy.business_hours}
              onChange={(e) =>
                setPolicy({ ...policy, business_hours: e.target.value })
              }
              placeholder="Mon-Fri 9-6, Sat 10-4, Closed Sun"
              className="mt-1 min-h-[150px]"
            />
            <p className="mt-2 text-xs text-muted-foreground">
              Tip: for per-day structured hours use AI Settings → Business hours.
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
