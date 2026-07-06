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
import {
  Plus,
  Pencil,
  Trash2,
  Package,
  Upload,
  Download,
  ImageIcon,
  Sparkles,
} from "lucide-react";
import { toast } from "@/components/ui/toast";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { downloadCsv, parseCsv, toCsv } from "@/lib/products/csv";
import { uploadProductImage } from "@/lib/storage";
import type { Product, ProductStatus } from "@/types/database";

type Form = Partial<Product> & { tags_text?: string };

const EMPTY: Form = {
  name: "",
  sku: "",
  price: 0,
  currency: "USD",
  stock: 0,
  description: "",
  image_url: "",
  status: "active",
  category: "",
  tags: [],
  tags_text: "",
  compare_at_price: null,
  weight: null,
  barcode: "",
  low_stock_threshold: 5,
};

export default function ProductsPage() {
  const [data, setData] = React.useState<Product[]>([]);
  const [count, setCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(10);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState<ProductStatus | "all">("all");
  const [category, setCategory] = React.useState<string>("all");
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Product | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [form, setForm] = React.useState<Form>(EMPTY);
  const [uploading, setUploading] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [importPreview, setImportPreview] = React.useState<{
    headers: string[];
    rows: Record<string, string>[];
  } | null>(null);
  const [importing, setImporting] = React.useState(false);
  const supabase = createClient();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const importRef = React.useRef<HTMLInputElement>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("products")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });
    if (status !== "all") q = q.eq("status", status);
    if (category !== "all") q = q.eq("category", category);
    if (search) {
      q = q.or(
        `name.ilike.%${search}%,sku.ilike.%${search}%,description.ilike.%${search}%,category.ilike.%${search}%,barcode.ilike.%${search}%`,
      );
    }
    q = q.range((page - 1) * pageSize, page * pageSize - 1);
    const { data: rows, count: total } = await q;
    setData((rows as Product[]) ?? []);
    setCount(total ?? 0);
    setLoading(false);
  }, [supabase, page, pageSize, search, status, category]);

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

  const onEdit = (p: Product) => {
    setEditing(p);
    setForm({ ...p, tags_text: (p.tags ?? []).join(", ") });
    setOpen(true);
  };

  const onDelete = async (p: Product) => {
    if (!confirm(`Delete "${p.name}"?`)) return;
    const { error } = await supabase.from("products").delete().eq("id", p.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Product deleted.");
    load();
  };

  const onUpload = async (file: File) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setUploading(true);
    try {
      const url = await uploadProductImage(file, user.id);
      setForm((f) => ({ ...f, image_url: url }));
      toast.success("Image uploaded.");
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Duplicate detection (same name + sku)
      let dup = supabase
        .from("products")
        .select("id")
        .eq("user_id", user.id)
        .ilike("name", form.name ?? "");
      if (form.sku) dup = dup.ilike("sku", form.sku);
      if (editing) dup = dup.neq("id", editing.id);
      const { data: existing } = await dup;
      if (existing && existing.length > 0) {
        if (!confirm("A similar product already exists. Save anyway?")) {
          setSubmitting(false);
          return;
        }
      }

      const payload = {
        name: form.name,
        sku: form.sku || null,
        price: Number(form.price) || 0,
        currency: form.currency || "USD",
        stock: Number(form.stock) || 0,
        description: form.description || null,
        image_url: form.image_url || null,
        status: form.status || "active",
        category: form.category || null,
        tags: (form.tags_text ?? "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        compare_at_price: form.compare_at_price ? Number(form.compare_at_price) : null,
        weight: form.weight ? Number(form.weight) : null,
        barcode: form.barcode || null,
        low_stock_threshold: Number(form.low_stock_threshold) || 0,
      };

      if (editing) {
        const { error } = await supabase
          .from("products")
          .update(payload)
          .eq("id", editing.id);
        if (error) throw error;
        toast.success("Product updated.");
      } else {
        const { error } = await supabase
          .from("products")
          .insert({ ...payload, user_id: user.id });
        if (error) throw error;
        toast.success("Product created.");
      }
      setOpen(false);
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const onExportCsv = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: rows } = await supabase
      .from("products")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    const headers = [
      "name",
      "sku",
      "price",
      "currency",
      "stock",
      "category",
      "tags",
      "status",
      "barcode",
      "description",
      "image_url",
      "low_stock_threshold",
    ];
    const csvRows = (rows ?? []).map((r: any) => ({
      name: r.name,
      sku: r.sku ?? "",
      price: r.price,
      currency: r.currency,
      stock: r.stock,
      category: r.category ?? "",
      tags: (r.tags ?? []).join("|"),
      status: r.status,
      barcode: r.barcode ?? "",
      description: r.description ?? "",
      image_url: r.image_url ?? "",
      low_stock_threshold: r.low_stock_threshold,
    }));
    downloadCsv(`products-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(headers, csvRows));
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
      const mapped = importPreview.rows.map((r) => ({
        user_id: user.id,
        name: r.name || r["name"] || "Untitled",
        sku: r.sku || null,
        price: Number(r.price ?? 0) || 0,
        currency: r.currency || "USD",
        stock: Number(r.stock ?? 0) || 0,
        category: r.category || null,
        tags: r.tags
          ? r.tags.split(/[|,]/).map((t) => t.trim()).filter(Boolean)
          : [],
        status: (r.status as ProductStatus) || "active",
        barcode: r.barcode || null,
        description: r.description || null,
        image_url: r.image_url || null,
        low_stock_threshold: Number(r.low_stock_threshold ?? 5) || 0,
      }));
      const { error } = await supabase.from("products").insert(mapped);
      if (error) throw error;
      toast.success(`Imported ${mapped.length} products.`);
      setImportOpen(false);
      setImportPreview(null);
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setImporting(false);
    }
  };

  // Stats
  const totalValue = data.reduce((s, p) => s + Number(p.price) * Number(p.stock), 0);
  const lowStock = data.filter(
    (p) => Number(p.stock) <= Number(p.low_stock_threshold || 0),
  ).length;

  return (
    <>
      <PageHeader
        title="Products"
        description="Your catalog. SellMind reads it before generating every reply."
        actions={
          <>
            <Button variant="outline" onClick={onExportCsv}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" /> Import CSV
            </Button>
            <Button onClick={onAdd}>
              <Plus className="h-4 w-4" /> New product
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <StatCard label="Products" value={count} icon={Package} delta="Total in catalog" />
        <StatCard
          label="Inventory value"
          value={formatCurrency(totalValue)}
          icon={Sparkles}
          delta="Sum of price × stock"
        />
        <StatCard
          label="Low stock"
          value={lowStock}
          icon={Package}
          delta="At or below threshold"
          tone="warning"
        />
        <StatCard
          label="Active"
          value={data.filter((p) => p.status === "active").length}
          icon={Package}
          delta="Visible to AI"
          tone="success"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search products…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-44 sm:w-64"
        />
        <Select
          value={status}
          onChange={(e) => { setStatus(e.target.value as any); setPage(1); }}
          className="w-36"
        >
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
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
          empty="No products yet. Add your catalog to power AI replies."
          columns={[
            {
              key: "name",
              header: "Product",
              render: (row) => (
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
                    {row.image_url ? (
                      <img
                        src={row.image_url}
                        alt=""
                        className="h-9 w-9 object-cover"
                      />
                    ) : (
                      <Package className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{row.name}</p>
                    {row.sku && (
                      <p className="truncate text-xs text-muted-foreground">
                        SKU: {row.sku}
                      </p>
                    )}
                  </div>
                </div>
              ),
            },
            {
              key: "price",
              header: "Price",
              render: (row) => formatCurrency(row.price, row.currency),
            },
            {
              key: "stock",
              header: "Stock",
              render: (row) => (
                <span
                  className={
                    Number(row.stock) <= Number(row.low_stock_threshold || 0)
                      ? "font-semibold text-amber-600"
                      : ""
                  }
                >
                  {row.stock}
                </span>
              ),
            },
            {
              key: "category",
              header: "Category",
              render: (row) =>
                row.category ? <Badge variant="secondary">{row.category}</Badge> : "—",
            },
            {
              key: "status",
              header: "Status",
              render: (row) => (
                <Badge
                  variant={
                    row.status === "active"
                      ? "success"
                      : row.status === "draft"
                        ? "warning"
                        : "secondary"
                  }
                >
                  {row.status}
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

      {/* Create / edit modal */}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Edit product" : "New product"}
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button form="product-form" type="submit" loading={submitting}>
              {editing ? "Save" : "Create"}
            </Button>
          </>
        }
      >
        <form id="product-form" onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-2 space-y-4">
              <div>
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={form.name ?? ""}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                  className="mt-1"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="sku">SKU</Label>
                  <Input
                    id="sku"
                    value={form.sku ?? ""}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="barcode">Barcode</Label>
                  <Input
                    id="barcode"
                    value={form.barcode ?? ""}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    className="mt-1"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={form.description ?? ""}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="category">Category</Label>
                  <Input
                    id="category"
                    value={form.category ?? ""}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="Apparel, Electronics…"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="tags">Tags (comma separated)</Label>
                  <Input
                    id="tags"
                    value={form.tags_text ?? ""}
                    onChange={(e) => setForm({ ...form, tags_text: e.target.value })}
                    placeholder="cotton, summer, sale"
                    className="mt-1"
                  />
                </div>
              </div>
            </div>
            <div className="space-y-3">
              <Label>Image</Label>
              <div className="rounded-lg border border-dashed border-border p-3">
                {form.image_url ? (
                  <img
                    src={form.image_url}
                    alt=""
                    className="h-32 w-full rounded object-cover"
                  />
                ) : (
                  <div className="grid h-32 w-full place-items-center text-muted-foreground">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                )}
                <div className="mt-2 flex gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUpload(f);
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileRef.current?.click()}
                    loading={uploading}
                    className="flex-1"
                  >
                    <Upload className="h-3.5 w-3.5" /> Upload
                  </Button>
                  {form.image_url && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setForm({ ...form, image_url: "" })}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <Label htmlFor="price">Price *</Label>
              <Input
                id="price"
                type="number"
                step="0.01"
                value={form.price ?? 0}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="compare_at_price">Compare at</Label>
              <Input
                id="compare_at_price"
                type="number"
                step="0.01"
                value={form.compare_at_price ?? ""}
                onChange={(e) =>
                  setForm({ ...form, compare_at_price: Number(e.target.value) })
                }
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="stock">Stock</Label>
              <Input
                id="stock"
                type="number"
                value={form.stock ?? 0}
                onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="low_stock">Low at</Label>
              <Input
                id="low_stock"
                type="number"
                value={form.low_stock_threshold ?? 0}
                onChange={(e) =>
                  setForm({ ...form, low_stock_threshold: Number(e.target.value) })
                }
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="weight">Weight</Label>
              <Input
                id="weight"
                type="number"
                step="0.01"
                value={form.weight ?? ""}
                onChange={(e) => setForm({ ...form, weight: Number(e.target.value) })}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="currency">Currency</Label>
              <Input
                id="currency"
                value={form.currency ?? "USD"}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="status">Status</Label>
              <Select
                id="status"
                value={form.status ?? "active"}
                onChange={(e) => setForm({ ...form, status: e.target.value as ProductStatus })}
                className="mt-1"
              >
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
          </div>
        </form>
      </Modal>

      {/* Import modal */}
      <Modal
        open={importOpen}
        onOpenChange={(o) => {
          setImportOpen(o);
          if (!o) setImportPreview(null);
        }}
        title="Import products from CSV"
        description="Columns: name, sku, price, currency, stock, category, tags, status, barcode, description, image_url, low_stock_threshold"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button onClick={onImportConfirm} loading={importing} disabled={!importPreview?.rows.length}>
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
