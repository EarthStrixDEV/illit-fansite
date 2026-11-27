import type { AdminPost, QueueItem, RunRow } from "@/lib/blog/admin-view";
import type { SavePostBody } from "@/lib/blog/admin-schema";
import { ApiError } from "../media/api";

export class BlogApiError extends ApiError {
  constructor(
    message: string,
    status: number,
    /** "flagged" when an approve needs the editor's confirmation. */
    readonly code?: string,
  ) {
    super(message, status);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new BlogApiError(
      "Could not reach the server. Check your connection and try again.",
      0,
    );
  }
  const body = await res.json().catch(() => null);
  if (!res.ok)
    throw new BlogApiError(
      body?.error ?? `Request failed (${res.status})`,
      res.status,
      typeof body?.code === "string" ? body.code : undefined,
    );
  return body as T;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export const fetchPosts = () =>
  request<{ items: AdminPost[] }>("/api/admin/blog/posts");

export const createPost = (body: SavePostBody) =>
  request<AdminPost>("/api/admin/blog/posts", jsonInit("POST", body));

export const savePost = (id: string, body: SavePostBody) =>
  request<AdminPost>(`/api/admin/blog/posts/${id}`, jsonInit("PATCH", body));

export const fetchJobs = () =>
  request<{ queue: QueueItem[]; runs: RunRow[] }>("/api/admin/blog/jobs");

export const approveJob = (
  jobId: string,
  publishedAt: string | null,
  confirmFlagged: boolean,
) =>
  request<{ item: QueueItem }>(
    `/api/admin/blog/jobs/${jobId}/review`,
    jsonInit("POST", { action: "approve", publishedAt, confirmFlagged }),
  );

export const rejectJob = (jobId: string) =>
  request<{ item: QueueItem }>(
    `/api/admin/blog/jobs/${jobId}/review`,
    jsonInit("POST", { action: "reject" }),
  );

export const moveJobToDrafts = (jobId: string) =>
  request<{ item: QueueItem }>(
    `/api/admin/blog/jobs/${jobId}/review`,
    jsonInit("POST", { action: "draft" }),
  );

export const removeParagraph = (
  jobId: string,
  target: { index: number; text: string },
) =>
  request<{ item: QueueItem }>(
    `/api/admin/blog/jobs/${jobId}/remove-paragraph`,
    jsonInit("POST", target),
  );
