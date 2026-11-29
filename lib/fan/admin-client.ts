// The Fan Club admin screen's calls to /api/admin/fan/**. Browser only (uses fetch).
import { ApiError } from "@/components/admin/media/api";
import type {
  AdminCountdown,
  AdminCountdownList,
  AdminMessage,
  AdminMessageList,
  AdminPhotocard,
  AdminPhotocardList,
  AdminRoom,
  AdminRoomItem,
  AdminRoomItemList,
  AdminRoomRef,
  CountdownKind,
  FanStatus,
  RoomFields,
  Teaser,
} from "./admin-view";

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

const BASE = "/api/admin/fan";
const del = <T = { deleted: true }>(url: string) =>
  request<T>(url, { method: "DELETE" });

// ---------------------------------------------------------------- bodies

export type CountdownBody = {
  title: string;
  kind: CountdownKind;
  targetAt: string;
  albumId: string | null;
  teasers: Teaser[];
  status: FanStatus;
};

export type PhotocardBody = {
  albumId: string;
  memberId: string;
  version: string;
  imageId: string | null;
  sortOrder: number;
  status: FanStatus;
};

export type ItemBody = {
  slug: string;
  name: string;
  ruleKind: string;
  ruleCount: number;
  modelId: string | null;
  status: FanStatus;
};

// ---------------------------------------------------------------- calls

export const fetchCountdowns = () =>
  request<AdminCountdownList>(`${BASE}/countdowns`);
export const createCountdown = (body: CountdownBody) =>
  request<AdminCountdown>(`${BASE}/countdowns`, jsonInit("POST", body));
export const updateCountdown = (id: string, body: CountdownBody) =>
  request<AdminCountdown>(`${BASE}/countdowns/${id}`, jsonInit("PATCH", body));
export const deleteCountdown = (id: string) => del(`${BASE}/countdowns/${id}`);

export const saveRoom = (countdownId: string, body: RoomFields) =>
  request<AdminRoom>(
    `${BASE}/countdowns/${countdownId}/room`,
    jsonInit("PUT", body),
  );
export const deleteRoom = (countdownId: string) =>
  del(`${BASE}/countdowns/${countdownId}/room`);

export const fetchPhotocards = () =>
  request<AdminPhotocardList>(`${BASE}/photocards`);
export const createPhotocard = (body: PhotocardBody) =>
  request<AdminPhotocard>(`${BASE}/photocards`, jsonInit("POST", body));
export const updatePhotocard = (id: string, body: PhotocardBody) =>
  request<AdminPhotocard>(`${BASE}/photocards/${id}`, jsonInit("PATCH", body));
export const deletePhotocard = (id: string) => del(`${BASE}/photocards/${id}`);
export const createPhotocardSet = (albumId: string) =>
  request<{ created: number; skipped: number }>(
    `${BASE}/photocards/set`,
    jsonInit("POST", { albumId }),
  );

export const fetchRoomItems = () =>
  request<AdminRoomItemList>(`${BASE}/room-items`);
export const createRoomItem = (body: ItemBody) =>
  request<AdminRoomItem>(`${BASE}/room-items`, jsonInit("POST", body));
export const updateRoomItem = (id: string, body: ItemBody) =>
  request<AdminRoomItem>(`${BASE}/room-items/${id}`, jsonInit("PATCH", body));
export const deleteRoomItem = (id: string) => del(`${BASE}/room-items/${id}`);

export const fetchRooms = () =>
  request<{ items: AdminRoomRef[] }>(`${BASE}/rooms`);
export const fetchMessages = (roomId: string, before?: number) =>
  request<AdminMessageList>(
    `${BASE}/messages?roomId=${encodeURIComponent(roomId)}${before ? `&before=${before}` : ""}`,
  );
export const setMessageHidden = (id: number, isHidden: boolean) =>
  request<AdminMessage>(
    `${BASE}/messages/${id}`,
    jsonInit("PATCH", { isHidden }),
  );
