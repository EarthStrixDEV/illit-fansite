import type {
  AdminSlide,
  AdminSlideList,
  HeroBody,
} from "@/lib/hero/admin-view";
import { ApiError } from "../media/api";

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

const BASE = "/api/admin/hero-slides";

export const fetchSlides = () => request<AdminSlideList>(BASE);

export const createSlide = (body: HeroBody) =>
  request<AdminSlide>(BASE, jsonInit("POST", body));

export const updateSlide = (id: string, body: HeroBody) =>
  request<AdminSlide>(`${BASE}/${id}`, jsonInit("PATCH", body));

export const deleteSlide = (id: string) =>
  request<{ deleted: true }>(`${BASE}/${id}`, { method: "DELETE" });

export const saveSlideOrder = (ids: string[]) =>
  request<{ ok: true }>(`${BASE}/reorder`, jsonInit("POST", { ids }));
