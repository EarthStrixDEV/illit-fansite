// What the hub knows about the visitor, read per request (never cached): guest, first visit, or a fan with a profile.
import { withUser } from "../db/client";
import { logFanActivity } from "./activity";
import { readFanProfile } from "./hub-queries";
import type { HubTheme, HubViewer } from "./hub-types";
import { DEFAULT_THEME, dayNumberSince } from "./hub-view";

export type LoadedViewer = { viewer: HubViewer; theme: HubTheme };

const logFailure = (what: string, e: unknown) =>
  console.error(what, e instanceof Error ? e.message : "unknown error");

/**
 * The signed-in fan's profile and their daily login. The login log is its own transaction: a failure there (the
 * database function raises on a banned account, say) must not hide the profile, and a failed profile read must not
 * undo the login. A failed read becomes `{ kind: "error" }` and never `{ kind: "new" }`: asking for a nickname
 * again could overwrite the real one.
 */
export async function loadViewer(
  userId: string | null,
  nowMs: number,
): Promise<LoadedViewer> {
  if (!userId) return { viewer: { kind: "guest" }, theme: DEFAULT_THEME };
  try {
    const [profile] = await Promise.all([
      withUser(userId, (db) => readFanProfile(db, userId)),
      withUser(userId, (db) => logFanActivity(db, "login")).catch((e) =>
        logFailure("fan hub: login log failed:", e),
      ),
    ]);
    if (!profile) return { viewer: { kind: "new" }, theme: DEFAULT_THEME };
    return {
      viewer: {
        kind: "member",
        nickname: profile.nickname,
        day: dayNumberSince(profile.joinedAt, nowMs),
      },
      theme: profile.theme,
    };
  } catch (e) {
    logFailure("fan hub: profile unavailable:", e);
    return { viewer: { kind: "error" }, theme: DEFAULT_THEME };
  }
}
