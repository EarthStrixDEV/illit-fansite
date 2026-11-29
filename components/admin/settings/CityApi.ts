import type {
  AdminSpot,
  AdminSpotList,
  SpotFields,
} from "@/lib/city/admin-view";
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

const BASE = "/api/admin/city/spots";

export const fetchSpots = () => request<AdminSpotList>(BASE);

export const createSpot = (body: SpotFields) =>
  request<AdminSpot>(BASE, jsonInit("POST", body));

export const updateSpot = (id: string, body: Partial<SpotFields>) =>
  request<AdminSpot>(`${BASE}/${id}`, jsonInit("PATCH", body));

export const deleteSpot = (id: string) =>
  request<{ deleted: true }>(`${BASE}/${id}`, { method: "DELETE" });
