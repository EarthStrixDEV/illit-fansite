// Fan Club hub reads and writes. The `read*` / `save*` functions take any Drizzle Postgres database, so tests run
// them on PGlite as `site_app` (RLS applies). On the site the public part runs through `cachedRead` (a tagged guest
// read) and the personal part through `withUser(userId, ...)`.
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { TAG } from "../cache";
import { cachedRead } from "../db/public";
import {
  albums,
  countdowns,
  fanProfiles,
  liveRooms,
  media,
  members,
} from "../db/schema";
import { safeHttpUrl } from "../members/public-view";
import { ALBUM_TYPE_LABEL, type AlbumType } from "../music/types";
import { BANGKOK, dayKeyInZone } from "../time";
import type { FanDb } from "./activity";
import type {
  FanProfileRow,
  HubContent,
  HubCountdown,
  HubEra,
  HubImage,
  HubMember,
  HubTeaser,
  HubTheme,
} from "./hub-types";
import { eraColors, formatDay, safeHex } from "./hub-view";

const MEMBER_FALLBACK = "#B8C8FF";

type ImageCols = {
  url: string | null;
  alt: string | null;
  credit: string | null;
};

/** Null when the media row is hidden by RLS (unlicensed or unused), which a left join returns as nulls. */
function toImage(cols: ImageCols, fallbackAlt: string): HubImage | null {
  const url = safeHttpUrl(cols.url);
  if (!url || !cols.credit) return null;
  return { url, alt: cols.alt?.trim() || fallbackAlt, credit: cols.credit };
}

export async function readHubMembers(db: FanDb): Promise<HubMember[]> {
  const rows = await db
    .select({
      id: members.id,
      name: members.stageName,
      nameNative: members.nameNative,
      color: members.colorHex,
      url: media.url,
      alt: media.alt,
      credit: media.credit,
    })
    .from(members)
    .leftJoin(media, eq(media.id, members.avatarId))
    .where(eq(members.status, "published"))
    .orderBy(asc(members.sortOrder), asc(members.stageName));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    nameNative: r.nameNative,
    color: safeHex(r.color, MEMBER_FALLBACK),
    photo: toImage(r, `Photo of ${r.name}`),
  }));
}

/** Published, dated releases, oldest first: the shelf reads left to right in time and the newest is the default era. */
export async function readHubEras(db: FanDb): Promise<HubEra[]> {
  const rows = await db
    .select({
      id: albums.id,
      title: albums.title,
      type: albums.albumType,
      releaseDate: albums.releaseDate,
      from: albums.themeFrom,
      to: albums.themeTo,
    })
    .from(albums)
    .where(
      and(
        eq(albums.status, "published"),
        sql`${albums.releaseDate} is not null`,
      ),
    )
    .orderBy(asc(albums.releaseDate), asc(albums.title), asc(albums.id));
  return rows.map((r, i) => ({
    id: r.id,
    title: r.title,
    sub: [
      ALBUM_TYPE_LABEL[r.type as AlbumType] ?? null,
      r.releaseDate ? formatDay(r.releaseDate) : null,
    ]
      .filter(Boolean)
      .join(" · "),
    ...eraColors(r.from, r.to, i),
  }));
}

const TeaserJson = z.object({
  label: z.string().trim().min(1).max(80),
  unlock_at: z.string().nullish(),
  media_id: z.guid().nullish(),
});

type RawTeaser = {
  label: string;
  unlockAt: string | null;
  mediaId: string | null;
};

/** Teaser entries from the jsonb column. A malformed entry is skipped, never a crash. */
export function parseTeasers(value: unknown): RawTeaser[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const t = TeaserJson.safeParse(item);
    if (!t.success) return [];
    const ms = t.data.unlock_at ? Date.parse(t.data.unlock_at) : NaN;
    return [
      {
        label: t.data.label,
        unlockAt: Number.isNaN(ms) ? null : new Date(ms).toISOString(),
        mediaId: t.data.media_id ?? null,
      },
    ];
  });
}

/**
 * The next published countdown that has not passed. A teaser carries its image only after its unlock time, and only
 * when that image is licensed and used by published content (RLS hides it otherwise), so a locked teaser never
 * leaks a picture.
 */
export async function readHubCountdown(
  db: FanDb,
  now: Date = new Date(),
): Promise<HubCountdown | null> {
  const [row] = await db
    .select({
      id: countdowns.id,
      title: countdowns.title,
      kind: countdowns.kind,
      targetAt: countdowns.targetAt,
      teasers: countdowns.teasers,
      roomId: liveRooms.id,
    })
    .from(countdowns)
    .leftJoin(liveRooms, eq(liveRooms.countdownId, countdowns.id))
    .where(
      and(eq(countdowns.status, "published"), gt(countdowns.targetAt, now)),
    )
    .orderBy(asc(countdowns.targetAt), asc(countdowns.id))
    .limit(1);
  if (!row) return null;

  const raw = parseTeasers(row.teasers);
  const open = (t: RawTeaser) =>
    t.unlockAt !== null && Date.parse(t.unlockAt) <= now.getTime();
  const ids = [
    ...new Set(raw.filter((t) => open(t) && t.mediaId).map((t) => t.mediaId!)),
  ];
  const images = new Map<string, HubImage>();
  if (ids.length > 0) {
    const rows = await db
      .select({
        id: media.id,
        url: media.url,
        alt: media.alt,
        credit: media.credit,
      })
      .from(media)
      .where(
        and(inArray(media.id, ids), sql`${media.mimeType} like 'image/%'`),
      );
    for (const m of rows) {
      const image = toImage(m, "Teaser image");
      if (image) images.set(m.id, image);
    }
  }

  const teasers: HubTeaser[] = raw.map((t) => ({
    label: t.label,
    unlockAt: t.unlockAt,
    image: open(t) && t.mediaId ? (images.get(t.mediaId) ?? null) : null,
  }));
  return {
    id: row.id,
    title: row.title,
    kind: row.kind as HubCountdown["kind"],
    targetAt: row.targetAt.toISOString(),
    teasers,
    hasRoom: row.roomId !== null,
  };
}

export async function readHubContent(
  db: FanDb,
  now: Date = new Date(),
): Promise<HubContent> {
  const [memberList, eras, countdown] = await Promise.all([
    readHubMembers(db),
    readHubEras(db),
    readHubCountdown(db, now),
  ]);
  return { members: memberList, eras, countdown };
}

const EMPTY: HubContent = { members: [], eras: [], countdown: null };

/**
 * Published hub content for any visitor. Refreshes when fan content, a member or a release is saved, and every
 * minute on its own: "the next countdown that has not passed" changes with the clock, not with a save.
 */
export const getHubContent = cachedRead(
  "fan:hub",
  [TAG.fan, TAG.members, TAG.music],
  (db) => readHubContent(db),
  EMPTY,
  { revalidate: 60 },
);

// ---------- The signed-in fan ----------

/** The fan's profile row, or null before the first visit sets a nickname. */
export async function readFanProfile(
  db: FanDb,
  userId: string,
): Promise<FanProfileRow | null> {
  const [row] = await db
    .select({
      nickname: fanProfiles.nickname,
      mode: fanProfiles.themeMode,
      biasId: fanProfiles.biasMemberId,
      eraId: fanProfiles.eraAlbumId,
      joinedAt: fanProfiles.joinedFandomAt,
    })
    .from(fanProfiles)
    .where(eq(fanProfiles.userId, userId));
  if (!row) return null;
  return {
    nickname: row.nickname,
    theme: {
      mode: row.mode === "bias" ? "bias" : "era",
      biasId: row.biasId,
      eraId: row.eraId,
    },
    joinedAt: row.joinedAt,
  };
}

export type ProfileChange = {
  nickname?: string;
  themeMode?: HubTheme["mode"];
  biasMemberId?: string | null;
  eraAlbumId?: string | null;
};

export type SaveResult =
  | { ok: true; profile: FanProfileRow }
  | {
      ok: false;
      code: "nickname_required" | "unknown_member" | "unknown_album";
    };

/**
 * Creates or updates the signed-in fan's profile. Only the fields in `change` are written. The first save needs a
 * nickname. A bias or era must be a published member or release (the foreign keys alone would accept a draft).
 * `joined_fandom_at` is set once, on the Thai calendar day of the first save.
 */
export async function saveFanProfile(
  db: FanDb,
  userId: string,
  change: ProfileChange,
  now: Date = new Date(),
): Promise<SaveResult> {
  if (change.biasMemberId) {
    const [m] = await db
      .select({ id: members.id })
      .from(members)
      .where(
        and(
          eq(members.id, change.biasMemberId),
          eq(members.status, "published"),
        ),
      );
    if (!m) return { ok: false, code: "unknown_member" };
  }
  if (change.eraAlbumId) {
    const [a] = await db
      .select({ id: albums.id })
      .from(albums)
      .where(
        and(eq(albums.id, change.eraAlbumId), eq(albums.status, "published")),
      );
    if (!a) return { ok: false, code: "unknown_album" };
  }

  const fields = {
    ...(change.themeMode !== undefined && { themeMode: change.themeMode }),
    ...(change.biasMemberId !== undefined && {
      biasMemberId: change.biasMemberId,
    }),
    ...(change.eraAlbumId !== undefined && { eraAlbumId: change.eraAlbumId }),
  };

  if (change.nickname !== undefined) {
    const nickname = change.nickname;
    await db
      .insert(fanProfiles)
      .values({
        userId,
        nickname,
        joinedFandomAt: dayKeyInZone(now, BANGKOK),
        ...fields,
      })
      .onConflictDoUpdate({
        target: fanProfiles.userId,
        set: { nickname, ...fields },
      });
  } else if (Object.keys(fields).length > 0) {
    const updated = await db
      .update(fanProfiles)
      .set(fields)
      .where(eq(fanProfiles.userId, userId))
      .returning({ userId: fanProfiles.userId });
    if (updated.length === 0) return { ok: false, code: "nickname_required" };
  }

  const profile = await readFanProfile(db, userId);
  if (!profile) return { ok: false, code: "nickname_required" };
  return { ok: true, profile };
}
