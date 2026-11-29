"use client";

/** One page of the list for the chosen filters, and the actions on it. */
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { BulkAction, NotificationPage, View } from "@/modules/notifications/types";
import { requestJson, sendAction } from "./api";
import { useNotifications } from "./NotificationsProvider";

export interface ListFilters {
  view: View;
  category: string;
  priority: string;
  search: string;
  page: number;
}

export const START: ListFilters = { view: "all", category: "all", priority: "all", search: "", page: 1 };

export function useNotificationList() {
  const { arrivals, refresh } = useNotifications();
  const [filters, setFilters] = useState<ListFilters>(START);
  const [data, setData] = useState<NotificationPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    const query = new URLSearchParams({ view: filters.view, page: String(filters.page) });
    if (filters.category !== "all") query.set("category", filters.category);
    if (filters.priority !== "all") query.set("priority", filters.priority);
    if (filters.search.trim()) query.set("search", filters.search.trim());
    try {
      const next = await requestJson<NotificationPage>(`/api/admin/notifications?${query}`);
      // A slower, older answer must not replace a newer one.
      if (request !== latestRequest.current) return;
      setError(null);
      // The last item of a page was removed: step back to a page that exists.
      if (next.items.length === 0 && filters.page > 1) setFilters((f) => ({ ...f, page: f.page - 1 }));
      else setData(next);
    } catch (cause) {
      if (request === latestRequest.current) setError(cause instanceof Error ? cause.message : "Could not load");
    }
  }, [filters]);

  // Typing waits a moment; everything else loads at once.
  useEffect(() => {
    const timer = setTimeout(() => void load(), filters.search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, arrivals, filters.search]);

  /** Changing what is shown starts again from the first page. */
  const change = (patch: Partial<ListFilters>) => setFilters((f) => ({ ...f, page: 1, ...patch }));

  const act = async (action: BulkAction, ids?: string[]) => {
    try {
      await sendAction(action, ids);
      await Promise.all([load(), refresh()]);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not update notifications");
    }
  };

  return { filters, change, data, error, act };
}
