import type { AdminMemberList } from "@/lib/members/admin-view";
import type { AdminAlbum } from "@/lib/music/admin-view";
import { ApiError } from "../media/api";
import type { ReleaseBody } from "./draft";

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

export const fetchRelease = (id: string) =>
  request<AdminAlbum>(`/api/admin/releases/${id}`);

export const createRelease = (body: ReleaseBody) =>
  request<AdminAlbum>("/api/admin/releases", jsonInit("POST", body));

export const updateRelease = (id: string, body: ReleaseBody) =>
  request<AdminAlbum>(`/api/admin/releases/${id}`, jsonInit("PATCH", body));

export const deleteRelease = (id: string) =>
  request<{ deleted: true }>(`/api/admin/releases/${id}`, {
    method: "DELETE",
  });

/** Members to put on tracks (published and draft; the caller drops archived ones). */
export const fetchMembers = () =>
  request<AdminMemberList>("/api/admin/members");
