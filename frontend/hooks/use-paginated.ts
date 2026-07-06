"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import type { Pagination } from "@/types/database";

interface UseTableOptions<T> {
  table: string;
  initialPageSize?: number;
  searchColumns?: string[];
  filter?: (q: any) => any;
  orderBy?: { column: string; ascending?: boolean };
  select?: string;
}

export function usePaginated<T>({
  table,
  initialPageSize = 10,
  searchColumns = [],
  filter,
  orderBy,
  select = "*",
}: UseTableOptions<T>) {
  const supabase = createClient();
  const [data, setData] = React.useState<T[]>([]);
  const [count, setCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(initialPageSize);
  const [search, setSearch] = React.useState("");

  const fetch = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from(table)
        .select(select, { count: "exact" });

      if (filter) query = filter(query);

      if (search && searchColumns.length) {
        const or = searchColumns
          .map((c) => `${c}.ilike.%${search}%`)
          .join(",");
        query = query.or(or);
      }

      if (orderBy) {
        query = query.order(orderBy.column, { ascending: orderBy.ascending ?? true });
      }

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data: rows, count: total, error: e } = await query;
      if (e) throw e;
      setData((rows ?? []) as T[]);
      setCount(total ?? 0);
    } catch (e: any) {
      setError(e.message || "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [supabase, table, select, filter, search, searchColumns, orderBy, page, pageSize]);

  React.useEffect(() => {
    fetch();
  }, [fetch]);

  return { data, count, loading, error, page, pageSize, setPage, search, setSearch, refresh: fetch };
}

export type { Pagination };
