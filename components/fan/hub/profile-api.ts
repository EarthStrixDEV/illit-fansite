import type { HubTheme } from "@/lib/fan/hub-types";

/** What the page may change. Send only the fields that changed; the first save must include a nickname. */
export type ProfileChange = {
  nickname?: string;
  themeMode?: HubTheme["mode"];
  biasMemberId?: string | null;
  eraAlbumId?: string | null;
};

export type SaveOutcome =
  { ok: true; nickname: string; day: number } | { ok: false; error: string };

export type SaveProfile = (change: ProfileChange) => Promise<SaveOutcome>;

/** The real saver: `PUT /api/fan/profile`. Never throws; a network failure is an `ok: false` answer. */
export const saveProfileViaApi: SaveProfile = async (change) => {
  try {
    const res = await fetch("/api/fan/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(change),
    });
    const data = (await res.json().catch(() => null)) as {
      error?: string;
      profile?: { nickname: string; day: number };
    } | null;
    if (res.ok && data?.profile)
      return {
        ok: true,
        nickname: data.profile.nickname,
        day: data.profile.day,
      };
    return { ok: false, error: data?.error ?? "Could not save. Try again." };
  } catch {
    return { ok: false, error: "Could not reach the server. Try again." };
  }
};
