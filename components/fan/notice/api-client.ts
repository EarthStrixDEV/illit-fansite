import type { NoticeItem, ReminderKind } from "@/lib/fan/notice-core";

export type ApiResult<T> = {
  ok: boolean;
  status: number;
  data: Partial<T> & { error?: string };
};

export type ScheduleSent = {
  created: number;
  alreadyThere: number;
  skippedNoTime: number;
};

/** What the reader calls. The page uses `httpApi`; the /kit-fan-notice preview swaps in sample answers. */
export type NoticeApi = {
  upload(file: File): Promise<ApiResult<{ id: string }>>;
  read(
    id: string,
  ): Promise<ApiResult<{ state: "done" | "failed"; items: NoticeItem[] }>>;
  setReminder(
    id: string,
    kind: ReminderKind,
    on: boolean,
  ): Promise<ApiResult<{ on: boolean; count: number }>>;
  sendToSchedule(id: string): Promise<ApiResult<ScheduleSent>>;
};

async function call<T>(url: string, init: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(url, { method: "POST", ...init });
  // A platform error page (for example a 413 over the body limit) is not JSON: the status still says what happened.
  const data = (await res.json().catch(() => ({}))) as ApiResult<T>["data"];
  return { ok: res.ok, status: res.status, data };
}

const jsonBody = (body: object): RequestInit => ({
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export const httpApi: NoticeApi = {
  upload(file) {
    const form = new FormData();
    form.set("file", file);
    return call("/api/fan/notice", { body: form });
  },
  read: (id) => call(`/api/fan/notice/${id}/read`, {}),
  setReminder: (id, kind, on) =>
    call(`/api/fan/notice/${id}/reminders`, jsonBody({ kind, on })),
  sendToSchedule: (id) => call(`/api/fan/notice/${id}/schedule`, jsonBody({})),
};
