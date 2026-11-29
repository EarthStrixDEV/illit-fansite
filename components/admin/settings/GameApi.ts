import type {
  AdminQuestion,
  AdminQuestionList,
  QuestionBody,
} from "@/lib/game/admin-view";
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

const BASE = "/api/admin/game/items";

export const fetchQuestions = () => request<AdminQuestionList>(BASE);

export const createQuestion = (body: QuestionBody) =>
  request<AdminQuestion>(BASE, jsonInit("POST", body));

/** The editor sends the whole question; the list's Active chip sends only `isActive`. */
export const updateQuestion = (id: string, body: Partial<QuestionBody>) =>
  request<AdminQuestion>(`${BASE}/${id}`, jsonInit("PATCH", body));

export const deleteQuestion = (id: string) =>
  request<{ deleted: true }>(`${BASE}/${id}`, { method: "DELETE" });

export const saveQuestionOrder = (ids: string[]) =>
  request<{ ok: true }>(`${BASE}/reorder`, jsonInit("POST", { ids }));
