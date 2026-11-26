import type { AdminMemberList } from "@/lib/members/admin-view";
import type { AdminAlbumList } from "@/lib/music/admin-view";
import type { AdminPhoto, AdminPhotoResult } from "@/lib/photos/admin-view";
import type { PhotoKind } from "@/lib/photos/types";
import { ApiError } from "./api";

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

/** What the form edits and sends. */
export type PhotoFields = {
  memberIds: string[];
  albumId: string | null;
  kind: PhotoKind | null;
  caption: string;
  takenOn: string | null;
  status: AdminPhoto["status"];
};

export const fetchPhotoForMedia = (mediaId: string) =>
  request<AdminPhotoResult>(`/api/admin/photos?mediaId=${mediaId}`);

export const createPhoto = (mediaId: string, fields: PhotoFields) =>
  request<AdminPhoto>(
    "/api/admin/photos",
    jsonInit("POST", { mediaId, ...fields }),
  );

export const updatePhoto = (id: string, fields: PhotoFields) =>
  request<AdminPhoto>(`/api/admin/photos/${id}`, jsonInit("PATCH", fields));

export const removePhoto = (id: string) =>
  request<{ deleted: true }>(`/api/admin/photos/${id}`, { method: "DELETE" });

export const fetchMembers = () =>
  request<AdminMemberList>("/api/admin/members");

export const fetchReleases = () =>
  request<AdminAlbumList>("/api/admin/releases");
