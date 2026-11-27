import type { AdminUser, AdminUserList, UserRole } from "@/lib/users/admin-view";
import { ApiError } from "../../media/api";

async function request<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (e) {
    // A search that was replaced by a newer one is cancelled on purpose; let the caller see that.
    if (e instanceof DOMException && e.name === "AbortError") throw e;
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

export const fetchUsers = (q: string, signal?: AbortSignal) =>
  request<AdminUserList>(
    `/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`,
    { signal },
  );

const patch = (id: string, body: { role: UserRole } | { banned: boolean }) =>
  request<AdminUser>(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

export const changeRole = (id: string, role: UserRole) => patch(id, { role });
export const changeBanned = (id: string, banned: boolean) =>
  patch(id, { banned });
