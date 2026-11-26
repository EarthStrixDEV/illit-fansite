import type { MediaListResult } from "@/lib/media/types";
import type { AdminMember } from "@/lib/members/admin-view";
import { ApiError } from "../media/api";
import type { MemberBody } from "./draft";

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

export const createMember = (body: MemberBody) =>
  request<AdminMember>("/api/admin/members", jsonInit("POST", body));

export const updateMember = (id: string, body: MemberBody) =>
  request<AdminMember>(`/api/admin/members/${id}`, jsonInit("PATCH", body));

export const deleteMember = (id: string) =>
  request<{ deleted: true }>(`/api/admin/members/${id}`, { method: "DELETE" });

export const saveOrder = (ids: string[]) =>
  request<{ ok: true }>("/api/admin/members/reorder", jsonInit("PUT", { ids }));

/** The whole media library, for the image picker. */
export const fetchMedia = () => request<MediaListResult>("/api/admin/media");
