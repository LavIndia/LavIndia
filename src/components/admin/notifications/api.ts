import type { BulkAction } from "@/modules/notifications/types";

/** Reads JSON, turning an error response into a thrown, readable message. */
export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "Something went wrong. Please try again.");
  return body as T;
}

export const sendAction = (action: BulkAction, ids?: string[]) =>
  requestJson<{ changed: number }>("/api/admin/notifications", {
    method: "POST",
    body: JSON.stringify({ action, ids }),
  });
