"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { DataTable, Pagination, SearchInput } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatDateTime } from "@/lib/utils";

export default function MessagesPage() {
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
      .from("messages")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });
    if (search) q = q.or(`content.ilike.%${search}%,sender_name.ilike.%${search}%`);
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
      <PageHeader
        title="Messages"
        description="Every Messenger conversation with your customers."
        actions={
          <SearchInput
            placeholder="Search messages…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-44 sm:w-64"
          />
        }
      />

      <SectionCard>
        <DataTable
          data={rows}
          loading={loading}
          empty="No messages yet."
          columns={[
            {
              key: "sender",
              header: "Sender",
              render: (r) => (
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarFallback>
                      {(r.sender_name || r.sender_id || "?")[0]?.toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate font-medium">{r.sender_name || r.sender_id}</span>
                </div>
              ),
            },
            {
              key: "content",
              header: "Message",
              render: (r) => <span className="line-clamp-1">{r.content}</span>,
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
            {
              key: "time",
              header: "Time",
              render: (r) => (
                <span className="text-muted-foreground">{formatDateTime(r.created_at)}</span>
              ),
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
