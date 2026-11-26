import type { AdminEvent } from "@/lib/schedule/admin-view";
import { ApiError } from "../media/api";
import type { EventBody } from "./draft";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(
      "Could not reach the server. Check your connection and try again.",
      0,
    );
  }
  const body = await res.json().catch(() => null);
  if (!res.ok)
    throw new ApiError(
      body?.error ?? `Request failed (${res.status})`,
      res.status,
    );
  return body as T;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export const createEvent = (body: EventBody) =>
  request<AdminEvent>("/api/admin/events", jsonInit("POST", body));

export const updateEvent = (id: string, body: EventBody) =>
  request<AdminEvent>(`/api/admin/events/${id}`, jsonInit("PATCH", body));

export const deleteEvent = (id: string) =>
  request<{ deleted: true }>(`/api/admin/events/${id}`, { method: "DELETE" });
