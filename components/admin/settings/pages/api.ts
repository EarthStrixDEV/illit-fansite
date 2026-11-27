import type {
  AdminPage,
  AdminPageList,
  PageBody,
} from "@/lib/pages/admin-view";
import { ApiError } from "../../media/api";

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

export const fetchPages = () => request<AdminPageList>("/api/admin/pages");

export const createPage = (
  body: Partial<PageBody> & Pick<PageBody, "slug" | "title">,
) => request<AdminPage>("/api/admin/pages", jsonInit("POST", body));

export const updatePage = (id: string, body: Partial<PageBody>) =>
  request<AdminPage>(`/api/admin/pages/${id}`, jsonInit("PATCH", body));

export const deletePage = (id: string) =>
  request<{ deleted: true }>(`/api/admin/pages/${id}`, { method: "DELETE" });
