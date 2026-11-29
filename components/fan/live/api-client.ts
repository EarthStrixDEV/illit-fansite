import type {
  FeedMessage,
  FeedResponse,
  LiveApi,
  LiveFailure,
  SendResult,
} from "@/lib/fan/live-core";

const REASONS: readonly LiveFailure[] = [
  "slow_mode",
  "closed",
  "not_allowed",
  "sign_in",
  "not_found",
];

const post = (url: string, body: unknown = {}) =>
  fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });

/** The real calls for one room: /api/fan/live/[id]/*. A network failure is a result or a throw the hook catches. */
export function createLiveApi(roomId: string): LiveApi {
  const base = `/api/fan/live/${roomId}`;
  return {
    async feed(after) {
      const res = await fetch(
        `${base}/feed${after > 0 ? `?after=${after}` : ""}`,
        {
          cache: "no-store",
        },
      );
      if (!res.ok) throw new Error(`feed ${res.status}`);
      return (await res.json()) as FeedResponse;
    },
    async heartbeat(anonId) {
      try {
        const res = await post(`${base}/heartbeat`, anonId ? { anonId } : {});
        return res.ok ? ((await res.json()) as { online: number }) : null;
      } catch {
        return null; // the next beat retries
      }
    },
    async send(body): Promise<SendResult> {
      try {
        const res = await post(`${base}/messages`, { body });
        if (res.ok) {
          const json = (await res.json()) as { message: FeedMessage };
          return { ok: true, message: json.message };
        }
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        const reason = REASONS.find((r) => r === json.error);
        return { ok: false, reason: reason ?? "network" };
      } catch {
        return { ok: false, reason: "network" };
      }
    },
    async cheer() {
      try {
        const res = await post(`${base}/cheer`);
        return res.ok ? ((await res.json()) as { cheers: number }) : null;
      } catch {
        return null; // a lost cheer is not worth an error
      }
    },
    async attend() {
      const res = await post(`${base}/attend`);
      if (!res.ok) throw new Error(`attend ${res.status}`);
    },
  };
}
