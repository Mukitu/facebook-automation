"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/components/ui/toast";
import { usePaginated } from "@/hooks/use-paginated";
import { PageHeader } from "./page-header";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { DataTable, Pagination, SearchInput } from "@/components/ui/table";
import { Plus, Pencil, Trash2, Power, PowerOff } from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";

export interface ResourceField {
  name: string;
  label: string;
  type: "text" | "textarea" | "number" | "select" | "boolean" | "url";
  required?: boolean;
  options?: { label: string; value: string }[];
  placeholder?: string;
}

interface ResourceManagerProps {
  title: string;
  description?: string;
  table: string;
  fields: ResourceField[];
  searchColumns?: string[];
  orderBy?: { column: string; ascending?: boolean };
  customColumns?: {
    key: string;
    header: string;
    render: (row: any) => React.ReactNode;
  }[];
  select?: string;
}

export function ResourceManager({
  title,
  description,
  table,
  fields,
  searchColumns = [],
  orderBy = { column: "created_at", ascending: false },
  customColumns,
  select = "*",
}: ResourceManagerProps) {
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<any | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [form, setForm] = React.useState<Record<string, any>>({});
  const supabase = createClient();

  const { data, count, loading, page, pageSize, setPage, search, setSearch, refresh } =
    usePaginated<any>({
      table,
      searchColumns,
      orderBy,
      select,
    });

  const onAdd = () => {
    setEditing(null);
    setForm(Object.fromEntries(fields.map((f) => [f.name, f.type === "boolean" ? true : ""])));
    setOpen(true);
  };

  const onEdit = (row: any) => {
    setEditing(row);
    setForm({ ...row });
    setOpen(true);
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this record? This cannot be undone.")) return;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Deleted.");
    refresh();
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const payload: Record<string, any> = {};
      for (const f of fields) {
        let v = form[f.name];
        if (f.type === "number") v = v === "" ? null : Number(v);
        if (v === "" && !f.required) v = null;
        payload[f.name] = v;
      }

      if (editing) {
        const { error } = await supabase.from(table).update(payload).eq("id", editing.id);
        if (error) throw error;
        toast.success("Updated.");
      } else {
        payload.user_id = user.id;
        const { error } = await supabase.from(table).insert(payload);
        if (error) throw error;
        toast.success("Created.");
      }
      setOpen(false);
      refresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to save.");
    } finally {
      setSubmitting(false);
    }
  };

  const defaultColumns = [
    ...fields.slice(0, 2).map((f) => ({
      key: f.name,
      header: f.label,
      render: (row: any) => (
        <span className="truncate">
          {row[f.name] === null || row[f.name] === undefined || row[f.name] === ""
            ? "—"
            : String(row[f.name])}
        </span>
      ),
    })),
    {
      key: "created_at",
      header: "Created",
      render: (row: any) => (
        <span className="text-muted-foreground">{formatDateTime(row.created_at)}</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (row: any) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => onEdit(row)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDelete(row.id)}
            className="text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  const columns = customColumns ?? defaultColumns;

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          <>
            <SearchInput
              placeholder="Search…"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-44 sm:w-64"
            />
            <Button onClick={onAdd}>
              <Plus className="h-4 w-4" /> New
            </Button>
          </>
        }
      />

      <DataTable
        data={data}
        columns={columns}
        loading={loading}
        empty="No records yet. Click 'New' to add one."
      />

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
        title={editing ? `Edit ${title.replace(/s$/, "")}` : `New ${title.replace(/s$/, "")}`}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button form="resource-form" type="submit" loading={submitting}>
              {editing ? "Save changes" : "Create"}
            </Button>
          </>
        }
      >
        <form id="resource-form" onSubmit={onSubmit} className="space-y-4">
          {fields.map((f) => (
            <div key={f.name}>
              <Label htmlFor={f.name}>
                {f.label}
                {f.required && <span className="ml-1 text-destructive">*</span>}
              </Label>
              {f.type === "textarea" ? (
                <Textarea
                  id={f.name}
                  className="mt-1"
                  value={form[f.name] ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.value }))}
                  placeholder={f.placeholder}
                  required={f.required}
                />
              ) : f.type === "select" ? (
                <Select
                  id={f.name}
                  className="mt-1"
                  value={form[f.name] ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.value }))}
                  required={f.required}
                >
                  <option value="">Select…</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              ) : f.type === "boolean" ? (
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!!form[f.name]}
                    onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.checked }))}
                  />
                  <span>{form[f.name] ? "Active" : "Inactive"}</span>
                </label>
              ) : (
                <Input
                  id={f.name}
                  type={f.type === "number" ? "number" : f.type === "url" ? "url" : "text"}
                  className="mt-1"
                  value={form[f.name] ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.value }))}
                  placeholder={f.placeholder}
                  required={f.required}
                />
              )}
            </div>
          ))}
        </form>
      </Modal>
    </>
  );
}
