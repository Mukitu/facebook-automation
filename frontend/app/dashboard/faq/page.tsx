"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, SectionCard, StatCard } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { DataTable, Pagination, SearchInput } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Upload, Download, HelpCircle } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { downloadCsv, parseCsv, toCsv } from "@/lib/products/csv";

type Faq = {
  id: string;
  user_id: string;
  question: string;
  answer: string;
  category: string | null;
  is_active: boolean;
  sort_order: number;
  tags: string[];
  priority: number;
  created_at: string;
  updated_at: string;
};

type Form = {
  id?: string;
  question: string;
  answer: string;
  category: string;
  is_active: boolean;
  sort_order: number;
  priority: number;
  tags_text: string;
};

const EMPTY: Form = {
  question: "",
  answer: "",
  category: "",
  is_active: true,
  sort_order: 0,
  priority: 0,
  tags_text: "",
};

export default function FaqPage() {
  const [data, setData] = React.useState<Faq[]>([]);
  const [count, setCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(10);
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState<string>("all");
  const [status, setStatus] = React.useState<string>("all");
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Faq | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [form, setForm] = React.useState<Form>(EMPTY);
  const [importOpen, setImportOpen] = React.useState(false);
  const [importPreview, setImportPreview] = React.useState<{
    headers: string[];
    rows: Record<string, string>[];
  } | null>(null);
  const [importing, setImporting] = React.useState(false);
  const supabase = createClient();
  const importRef = React.useRef<HTMLInputElement>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("faq")
      .select("*", { count: "exact" })
      .order("priority", { ascending: false })
      .order("sort_order", { ascending: true });
    if (category !== "all") q = q.eq("category", category);
    if (status === "active") q = q.eq("is_active", true);
    if (status === "inactive") q = q.eq("is_active", false);
    if (search) {
      q = q.or(`question.ilike.%${search}%,answer.ilike.%${search}%`);
    }
    q = q.range((page - 1) * pageSize, page * pageSize - 1);
    const { data: rows, count: total } = await q;
    setData((rows as Faq[]) ?? []);
    setCount(total ?? 0);
    setLoading(false);
  }, [supabase, page, pageSize, search, category, status]);

  React.useEffect(() => {
    load();
  }, [load]);

  const categories = React.useMemo(() => {
    const s = new Set<string>();
    data.forEach((d) => d.category && s.add(d.category));
    return Array.from(s).sort();
  }, [data]);

  const onAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY });
    setOpen(true);
  };

  const onEdit = (f: Faq) => {
    setEditing(f);
    setForm({
      id: f.id,
      question: f.question,
      answer: f.answer,
      category: f.category ?? "",
      is_active: f.is_active,
      sort_order: f.sort_order,
      priority: f.priority,
      tags_text: (f.tags ?? []).join(", "),
    });
    setOpen(true);
  };

  const onDelete = async (f: Faq) => {
    if (!confirm(`Delete "${f.question}"?`)) return;
    const { error } = await supabase.from("faq").delete().eq("id", f.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Deleted.");
    load();
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // dup detection
      let dup = supabase
        .from("faq")
        .select("id")
        .eq("user_id", user.id)
        .ilike("question", form.question);
      if (editing) dup = dup.neq("id", editing.id);
      const { data: existing } = await dup;
      if (existing && existing.length > 0) {
        if (!confirm("A similar question already exists. Save anyway?")) {
          setSubmitting(false);
          return;
        }
      }

      const payload = {
        question: form.question,
        answer: form.answer,
        category: form.category || null,
        is_active: form.is_active,
        sort_order: Number(form.sort_order) || 0,
        priority: Number(form.priority) || 0,
        tags: form.tags_text
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      };

      if (editing) {
        const { error } = await supabase
          .from("faq")
          .update(payload)
          .eq("id", editing.id);
        if (error) throw error;
        toast.success("FAQ updated.");
      } else {
        const { error } = await supabase
          .from("faq")
          .insert({ ...payload, user_id: user.id });
        if (error) throw error;
        toast.success("FAQ created.");
      }
      setOpen(false);
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const onExport = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: rows } = await supabase
      .from("faq")
      .select("*")
      .eq("user_id", user.id)
      .order("priority", { ascending: false });
    const headers = ["question", "answer", "category", "tags", "priority", "is_active"];
    const csvRows = (rows ?? []).map((r: any) => ({
      question: r.question,
      answer: r.answer,
      category: r.category ?? "",
      tags: (r.tags ?? []).join("|"),
      priority: r.priority,
      is_active: r.is_active ? "true" : "false",
    }));
    downloadCsv(`faq-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(headers, csvRows));
  };

  const onImportFile = async (file: File) => {
    const text = await file.text();
    const parsed = parseCsv(text);
    if (parsed.rows.length === 0) {
      toast.error("CSV is empty.");
      return;
    }
    setImportPreview(parsed);
  };

  const onImportConfirm = async () => {
    if (!importPreview) return;
    setImporting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");
      const mapped = importPreview.rows
        .filter((r) => r.question && r.answer)
        .map((r) => ({
          user_id: user.id,
          question: r.question,
          answer: r.answer,
          category: r.category || null,
          tags: r.tags
            ? r.tags.split(/[|,]/).map((t) => t.trim()).filter(Boolean)
            : [],
          priority: Number(r.priority ?? 0) || 0,
          is_active: r.is_active === "true" || r.is_active === "1" || r.is_active === "",
          sort_order: 0,
        }));
      const { error } = await supabase.from("faq").insert(mapped);
      if (error) throw error;
      toast.success(`Imported ${mapped.length} FAQ entries.`);
      setImportOpen(false);
      setImportPreview(null);
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setImporting(false);
    }
  };

  const activeCount = data.filter((d) => d.is_active).length;
  const categoryCount = categories.length;

  return (
    <>
      <PageHeader
        title="FAQ"
        description="Predefined answers. SellMind uses these to answer quickly and consistently."
        actions={
          <>
            <Button variant="outline" onClick={onExport}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" /> Import CSV
            </Button>
            <Button onClick={onAdd}>
              <Plus className="h-4 w-4" /> New FAQ
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="FAQ entries" value={count} icon={HelpCircle} delta="Total in library" />
        <StatCard
          label="Active"
          value={activeCount}
          icon={HelpCircle}
          delta="Currently in use"
          tone="success"
        />
        <StatCard
          label="Categories"
          value={categoryCount}
          icon={HelpCircle}
          delta="Distinct topics"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search FAQ…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-44 sm:w-64"
        />
        <Select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="w-36"
        >
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </Select>
        <Select
          value={category}
          onChange={(e) => { setCategory(e.target.value); setPage(1); }}
          className="w-40"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </div>

      <SectionCard>
        <DataTable
          data={data}
          loading={loading}
          empty="No FAQ yet. Add your first entry to get started."
          columns={[
            {
              key: "question",
              header: "Question",
              render: (row) => (
                <div className="min-w-0">
                  <p className="truncate font-medium">{row.question}</p>
                  <p className="truncate text-xs text-muted-foreground">{row.answer}</p>
                </div>
              ),
            },
            {
              key: "category",
              header: "Category",
              render: (row) =>
                row.category ? <Badge variant="secondary">{row.category}</Badge> : "—",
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
        title={editing ? "Edit FAQ" : "New FAQ"}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button form="faq-form" type="submit" loading={submitting}>
              {editing ? "Save" : "Create"}
            </Button>
          </>
        }
      >
        <form id="faq-form" onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label htmlFor="question">Question *</Label>
            <Input
              id="question"
              required
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="answer">Answer *</Label>
            <Textarea
              id="answer"
              required
              value={form.answer}
              onChange={(e) => setForm({ ...form, answer: e.target.value })}
              className="mt-1 min-h-[100px]"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="category">Category</Label>
              <Input
                id="category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Shipping, Returns…"
                className="mt-1"
              />
            </div>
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
              <Label htmlFor="sort_order">Sort order</Label>
              <Input
                id="sort_order"
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
                className="mt-1"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="tags">Tags (comma separated)</Label>
            <Input
              id="tags"
              value={form.tags_text}
              onChange={(e) => setForm({ ...form, tags_text: e.target.value })}
              placeholder="shipping, international"
              className="mt-1"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Active — used by AI
          </label>
        </form>
      </Modal>

      <Modal
        open={importOpen}
        onOpenChange={(o) => {
          setImportOpen(o);
          if (!o) setImportPreview(null);
        }}
        title="Import FAQ from CSV"
        description="Columns: question, answer, category, tags, priority, is_active"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={onImportConfirm}
              loading={importing}
              disabled={!importPreview?.rows.length}
            >
              Import {importPreview?.rows.length ?? 0} rows
            </Button>
          </>
        }
      >
        <input
          ref={importRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportFile(f);
            if (importRef.current) importRef.current.value = "";
          }}
        />
        <Button onClick={() => importRef.current?.click()} variant="outline" className="w-full">
          <Upload className="h-4 w-4" /> Choose CSV file
        </Button>
        {importPreview && (
          <div className="mt-4 max-h-72 overflow-auto rounded-md border border-border">
            <table className="w-full text-xs">
              <thead className="bg-muted/40">
                <tr>
                  {importPreview.headers.map((h) => (
                    <th key={h} className="px-2 py-2 text-left font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {importPreview.rows.slice(0, 25).map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    {importPreview.headers.map((h) => (
                      <td key={h} className="px-2 py-1 align-top">
                        {r[h]?.slice(0, 30) || ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {importPreview.rows.length > 25 && (
              <p className="p-2 text-xs text-muted-foreground">
                … and {importPreview.rows.length - 25} more rows
              </p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
