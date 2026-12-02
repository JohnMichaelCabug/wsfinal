"use client";

import { useCallback, useEffect, useState } from "react";
import { callN8nRows, type CrudRequest } from "@/lib/n8n";
import type { TableName } from "@/lib/types";

export function useCrud<T>(table: TableName) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const data = await callN8nRows<T>({ table, action: "read" });
      setRows(data);
      return data;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load records from n8n.";
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [table]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await callN8nRows<T>({ table, action: "read" });
        if (!cancelled) setRows(data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load records from n8n.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [table]);

  const mutate = useCallback(
    async (request: Omit<CrudRequest, "table">) => {
      setSaving(true);
      setError(null);
      try {
        const result = await callN8nRows<T>({ table, ...request });
        const fresh = await callN8nRows<T>({ table, action: "read" });
        setRows(fresh);
        return result;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "The n8n request failed.",
        );
        throw err;
      } finally {
        setSaving(false);
        setLoading(false);
      }
    },
    [table],
  );

  return {
    rows,
    loading,
    saving,
    error,
    refresh,
    mutate,
    setError,
  };
}
