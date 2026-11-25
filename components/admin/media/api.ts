import type {
  MediaDetail,
  MediaItem,
  MediaKind,
  MediaLicense,
} from "@/lib/media/types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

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
  if (!res.ok) {
    throw new ApiError(
      body?.error ?? `Request failed (${res.status})`,
      res.status,
    );
  }
  return body as T;
}

export type UploadFields = {
  alt: string;
  credit: string;
  kind: MediaKind;
  license: MediaLicense;
  sourceUrl: string;
};

export function uploadMedia(file: File, fields: UploadFields) {
  const form = new FormData();
  form.set("file", file);
  form.set("alt", fields.alt);
  form.set("credit", fields.credit);
  form.set("kind", fields.kind);
  form.set("license", fields.license);
  if (fields.sourceUrl.trim()) form.set("source_url", fields.sourceUrl.trim());
  return request<MediaItem>("/api/admin/media", { method: "POST", body: form });
}

export const fetchMediaDetail = (id: string) =>
  request<MediaDetail>(`/api/admin/media/${id}`);

export function patchMedia(
  id: string,
  patch: Partial<{
    alt: string;
    credit: string;
    kind: MediaKind;
    license: MediaLicense;
    sourceUrl: string | null;
  }>,
) {
  return request<MediaItem>(`/api/admin/media/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export function replaceMediaFile(id: string, file: File) {
  const form = new FormData();
  form.set("file", file);
  return request<MediaItem>(`/api/admin/media/${id}/file`, {
    method: "PUT",
    body: form,
  });
}

export const deleteMedia = (id: string) =>
  request<{ deleted: true }>(`/api/admin/media/${id}`, { method: "DELETE" });
