import type {
  AdminSettings,
  AdminSettingsResponse,
  SaveSettingResponse,
  SettingIssue,
} from "@/lib/settings/admin-view";
import type { SettingKey } from "@/lib/settings/schema";
import { ApiError } from "../media/api";

/** A refused request. For an invalid save, `issues` say which field and why. */
export class SettingsApiError extends ApiError {
  constructor(
    message: string,
    status: number,
    readonly issues: SettingIssue[],
  ) {
    super(message, status);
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
    const message = body?.error ?? `Request failed (${res.status})`;
    throw new SettingsApiError(
      message,
      res.status,
      Array.isArray(body?.issues) ? body.issues : [],
    );
  }
  return body as T;
}

let inflight: Promise<AdminSettings> | null = null;

/** Every setting. Sections that mount together share one request. */
export function loadSettings(): Promise<AdminSettings> {
  if (!inflight) {
    const p = request<AdminSettingsResponse>("/api/admin/settings").then(
      (r) => r.settings,
    );
    inflight = p;
    const clear = () => {
      if (inflight === p) inflight = null;
    };
    p.then(clear, clear);
  }
  return inflight;
}

export const putSetting = (key: SettingKey, value: unknown) =>
  request<SaveSettingResponse>("/api/admin/settings", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key, value }),
  });
