// Types and pure rules shared by the admin Fan Club API and screen (no React, no database).
import { formatKstAndBangkok } from "@/lib/time";

/** Fan content is published or not. The database enum also has 'archived'; nothing here writes it. */
export const FAN_STATUSES = ["draft", "published"] as const;
export type FanStatus = (typeof FAN_STATUSES)[number];
export const FAN_STATUS_LABEL: Record<FanStatus, string> = {
  draft: "Draft",
  published: "Published",
};

export const toFanStatus = (status: string): FanStatus =>
  status === "published" ? "published" : "draft";

export const MODEL_KIND = "models";
export const MODEL_MIME = "model/gltf-binary";

// ---------------------------------------------------------------- media

/** A licensed image or model from the Media library, as the pickers list it. */
export type MediaOption = {
  id: string;
  /** File name without the folder. */
  name: string;
  url: string;
  alt: string | null;
  credit: string;
  license: string;
};

/** The media facts the rules below look at. */
export type MediaFacts = { mimeType: string; kind: string; license: string };

/** Why this media file cannot be a teaser or card image, or null. A 'todo' license is hidden on the live site. */
export function imageProblem(file: MediaFacts | undefined): string | null {
  if (!file) return "The chosen image no longer exists. Pick another.";
  if (!file.mimeType.startsWith("image/"))
    return "That file is not an image. Pick a photo or a graphic.";
  if (file.license === "todo")
    return "That image has no license yet. Set its license on the Media page, or pick another.";
  return null;
}

/** Why this media file cannot be a room item's model, or null. */
export function modelProblem(file: MediaFacts | undefined): string | null {
  if (!file) return "The chosen model no longer exists. Pick another.";
  if (file.kind !== MODEL_KIND || file.mimeType !== MODEL_MIME)
    return "That file is not a .glb model. Pick a model from the library.";
  if (file.license === "todo")
    return "That model has no license yet. Set its license on the Media page, or pick another.";
  return null;
}

// ---------------------------------------------------------------- countdowns

export const COUNTDOWN_KINDS = ["comeback", "anniversary", "release"] as const;
export type CountdownKind = (typeof COUNTDOWN_KINDS)[number];
export const KIND_LABEL: Record<CountdownKind, string> = {
  comeback: "Comeback",
  anniversary: "Anniversary",
  release: "Release",
};

export const TITLE_MAX = 120;
export const MAX_TEASERS = 8;
export const TEASER_LABEL_MAX = 60;

/** How long after its target a countdown may still be published (the hub shows "just happened"). */
export const RECENT_DAYS = 7;
const DAY_MS = 24 * 3_600_000;

export type Teaser = {
  label: string;
  /** ISO instant: the teaser's image goes public at this time. */
  unlockAt: string;
  mediaId: string;
};

/** Stored form: `[{label, unlock_at, media_id}]`. The database function app.media_is_public reads these keys. */
export type StoredTeaser = {
  label: string;
  unlock_at: string;
  media_id: string;
};

export const toStoredTeasers = (teasers: Teaser[]): StoredTeaser[] =>
  teasers.map((t) => ({
    label: t.label,
    unlock_at: t.unlockAt,
    media_id: t.mediaId,
  }));

/** Reads the jsonb column defensively: a row written by hand with a wrong shape is skipped, not a crash. */
export function fromStoredTeasers(value: unknown): Teaser[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): Teaser[] => {
    if (!raw || typeof raw !== "object") return [];
    const t = raw as Record<string, unknown>;
    if (
      typeof t.label !== "string" ||
      typeof t.unlock_at !== "string" ||
      typeof t.media_id !== "string" ||
      Number.isNaN(Date.parse(t.unlock_at))
    )
      return [];
    return [
      {
        label: t.label,
        unlockAt: new Date(t.unlock_at).toISOString(),
        mediaId: t.media_id,
      },
    ];
  });
}

export type AdminRoom = {
  id: string;
  countdownId: string;
  opensAt: string;
  closesAt: string;
  slowModeSec: number;
  cheers: number;
};

export type AdminCountdown = {
  id: string;
  title: string;
  kind: CountdownKind;
  targetAt: string;
  albumId: string | null;
  teasers: Teaser[];
  status: FanStatus;
  room: AdminRoom | null;
};

export type AlbumOption = {
  id: string;
  title: string;
  status: FanStatus;
  releaseDate: string | null;
};

export type MemberOption = {
  id: string;
  stageName: string;
  colorHex: string;
  status: FanStatus;
};

export type AdminCountdownList = {
  items: AdminCountdown[];
  options: { albums: AlbumOption[]; images: MediaOption[] };
};

export type CountdownFields = {
  title: string;
  targetAt: string;
  teasers: Teaser[];
};

export type FanIssue<K extends string> = { field: K; message: string };

/** Problems in the countdown fields that are present (a field left out, as in a PATCH, is not checked). */
export function countdownIssues(
  f: Partial<CountdownFields>,
): FanIssue<"title" | "targetAt" | "teasers">[] {
  const issues: FanIssue<"title" | "targetAt" | "teasers">[] = [];
  const add = (field: "title" | "targetAt" | "teasers", message: string) =>
    issues.push({ field, message });

  if (f.title !== undefined) {
    if (!f.title.trim()) add("title", "Add a title");
    else if (f.title.trim().length > TITLE_MAX)
      add("title", `Title is longer than ${TITLE_MAX} characters`);
  }
  if (f.targetAt !== undefined && Number.isNaN(Date.parse(f.targetAt)))
    add("targetAt", "Use a valid date and time");
  if (f.teasers !== undefined) {
    if (f.teasers.length > MAX_TEASERS)
      add("teasers", `A countdown can have at most ${MAX_TEASERS} teasers`);
    for (const [i, t] of f.teasers.entries()) {
      if (!t.label.trim()) add("teasers", `Teaser ${i + 1} needs a label`);
      else if (t.label.trim().length > TEASER_LABEL_MAX)
        add(
          "teasers",
          `Teaser ${i + 1}'s label is longer than ${TEASER_LABEL_MAX} characters`,
        );
      if (Number.isNaN(Date.parse(t.unlockAt)))
        add("teasers", `Teaser ${i + 1} needs a valid unlock time`);
      if (!t.mediaId) add("teasers", `Teaser ${i + 1} needs an image`);
    }
  }
  return issues;
}

/** A published countdown needs a title and a target that is ahead of now or at most RECENT_DAYS behind it. */
export function publishProblem(
  f: { status: FanStatus; title: string; targetAt: string },
  now: Date = new Date(),
): string | null {
  if (f.status !== "published") return null;
  if (!f.title.trim()) return "A published countdown needs a title";
  const target = Date.parse(f.targetAt);
  if (Number.isNaN(target)) return "Use a valid date and time";
  if (target < now.getTime() - RECENT_DAYS * DAY_MS)
    return `A published countdown needs a target in the future, or at most ${RECENT_DAYS} days ago. Move the date or save it as a draft.`;
  return null;
}

export type CountdownPhase = "draft" | "upcoming" | "recent" | "past";

export const PHASE_LABEL: Record<CountdownPhase, string> = {
  draft: "Draft",
  upcoming: "Upcoming",
  recent: "Just passed",
  past: "Past",
};
export const PHASE_TONE: Record<
  CountdownPhase,
  "ok" | "warn" | "neutral" | "acc"
> = { draft: "warn", upcoming: "ok", recent: "acc", past: "neutral" };

export function countdownPhase(
  c: Pick<AdminCountdown, "status" | "targetAt">,
  now: Date = new Date(),
): CountdownPhase {
  if (c.status !== "published") return "draft";
  const target = Date.parse(c.targetAt);
  if (target >= now.getTime()) return "upcoming";
  return target >= now.getTime() - RECENT_DAYS * DAY_MS ? "recent" : "past";
}

/** "Sat, Jul 25, 18:00 KST · 16:00 ICT". */
export const whenLabel = (iso: string): string =>
  formatKstAndBangkok(iso).label;

// ---------------------------------------------------------------- live rooms

export const SLOW_MODE_MAX = 60;
export const DEFAULT_SLOW_MODE = 5;

export type RoomFields = {
  opensAt: string;
  closesAt: string;
  slowModeSec: number;
};

export function roomIssues(
  f: Partial<RoomFields>,
): FanIssue<keyof RoomFields>[] {
  const issues: FanIssue<keyof RoomFields>[] = [];
  const add = (field: keyof RoomFields, message: string) =>
    issues.push({ field, message });
  if (f.opensAt !== undefined && Number.isNaN(Date.parse(f.opensAt)))
    add("opensAt", "Use a valid date and time");
  if (f.closesAt !== undefined && Number.isNaN(Date.parse(f.closesAt)))
    add("closesAt", "Use a valid date and time");
  if (
    f.opensAt &&
    f.closesAt &&
    Date.parse(f.closesAt) <= Date.parse(f.opensAt)
  )
    add("closesAt", "The room must close after it opens");
  if (
    f.slowModeSec !== undefined &&
    (!Number.isInteger(f.slowModeSec) ||
      f.slowModeSec < 0 ||
      f.slowModeSec > SLOW_MODE_MAX)
  )
    add("slowModeSec", `Slow mode is 0 to ${SLOW_MODE_MAX} seconds`);
  return issues;
}

// ---------------------------------------------------------------- photocards

/** The versions the "create the set" action makes for every member. */
export const SET_VERSIONS = ["A", "B"] as const;
export const VERSION_MAX = 12;
export const VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/;
export const SORT_MAX = 9999;

export type AdminPhotocard = {
  id: string;
  albumId: string;
  memberId: string;
  version: string;
  imageId: string | null;
  image: MediaOption | null;
  sortOrder: number;
  status: FanStatus;
};

export type AdminPhotocardList = {
  items: AdminPhotocard[];
  options: {
    albums: AlbumOption[];
    members: MemberOption[];
    images: MediaOption[];
  };
};

export type PhotocardFields = { version: string; sortOrder: number };

export function photocardIssues(
  f: Partial<PhotocardFields>,
): FanIssue<keyof PhotocardFields>[] {
  const issues: FanIssue<keyof PhotocardFields>[] = [];
  if (f.version !== undefined) {
    const v = f.version.trim();
    if (!v)
      issues.push({ field: "version", message: "Add a version, like A or B" });
    else if (v.length > VERSION_MAX)
      issues.push({
        field: "version",
        message: `Version is longer than ${VERSION_MAX} characters`,
      });
    else if (!VERSION_PATTERN.test(v))
      issues.push({
        field: "version",
        message: "Use letters, numbers, spaces, dots, dashes",
      });
  }
  if (
    f.sortOrder !== undefined &&
    (!Number.isInteger(f.sortOrder) ||
      f.sortOrder < 0 ||
      f.sortOrder > SORT_MAX)
  )
    issues.push({
      field: "sortOrder",
      message: `Sort order is a whole number from 0 to ${SORT_MAX}`,
    });
  return issues;
}

/** A published card is shown with its member and album, so both must be published too. */
export function cardReferenceProblem(
  album: { title: string; status: string } | undefined,
  member: { stageName: string; status: string } | undefined,
  status: FanStatus,
): string | null {
  if (!album) return "The chosen album no longer exists. Pick another.";
  if (!member) return "The chosen member no longer exists. Pick another.";
  if (status !== "published") return null;
  if (album.status !== "published")
    return `Publish the album "${album.title}" first, or save the card as a draft.`;
  if (member.status !== "published")
    return `Publish the member ${member.stageName} first, or save the card as a draft.`;
  return null;
}

// ---------------------------------------------------------------- room items

export const RULE_KINDS = [
  "login",
  "card",
  "live_attend",
  "mission",
  "stream_log",
] as const;
export type RuleKind = (typeof RULE_KINDS)[number];

/** What each rule counts. `mission` and `stream_log` have no way to be earned on this site yet. */
export const RULE_LABEL: Record<RuleKind, string> = {
  login: "Days signed in",
  card: "Photocards collected",
  live_attend: "Live rooms attended",
  mission: "Missions done (nothing earns this yet)",
  stream_log: "Stream minutes logged (nothing earns this yet)",
};

/** The database accepts a whole number of 1 to 9 digits. */
export const RULE_COUNT_MAX = 999_999_999;
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,48}$/;
export const NAME_MAX = 60;

export type AdminRoomItem = {
  id: string;
  slug: string;
  name: string;
  ruleKind: RuleKind;
  ruleCount: number;
  modelId: string | null;
  model: MediaOption | null;
  status: FanStatus;
};

export type AdminRoomItemList = {
  items: AdminRoomItem[];
  options: { models: MediaOption[] };
};

export type ItemFields = {
  slug: string;
  name: string;
  ruleKind: string;
  ruleCount: number;
};

export function itemIssues(
  f: Partial<ItemFields>,
): FanIssue<keyof ItemFields>[] {
  const issues: FanIssue<keyof ItemFields>[] = [];
  const add = (field: keyof ItemFields, message: string) =>
    issues.push({ field, message });
  if (f.slug !== undefined && !SLUG_PATTERN.test(f.slug))
    add(
      "slug",
      "Use lowercase letters, numbers and dashes, up to 49 characters",
    );
  if (f.name !== undefined) {
    if (!f.name.trim()) add("name", "Add a name");
    else if (f.name.trim().length > NAME_MAX)
      add("name", `Name is longer than ${NAME_MAX} characters`);
  }
  if (
    f.ruleKind !== undefined &&
    !(RULE_KINDS as readonly string[]).includes(f.ruleKind)
  )
    add("ruleKind", "Choose what the rule counts");
  if (
    f.ruleCount !== undefined &&
    (!Number.isInteger(f.ruleCount) ||
      f.ruleCount < 1 ||
      f.ruleCount > RULE_COUNT_MAX)
  )
    add("ruleCount", "The count is a whole number of 1 or more");
  return issues;
}

/** "Sign in on 3 days" in words, for the list and the fan's locked item. */
export const ruleText = (kind: RuleKind, count: number): string => {
  const n = count.toLocaleString("en-US");
  switch (kind) {
    case "login":
      return `Sign in on ${n} ${count === 1 ? "day" : "days"}`;
    case "card":
      return `Collect ${n} ${count === 1 ? "photocard" : "photocards"}`;
    case "live_attend":
      return `Attend ${n} live ${count === 1 ? "room" : "rooms"}`;
    case "mission":
      return `Finish ${n} ${count === 1 ? "mission" : "missions"}`;
    case "stream_log":
      return `Log ${n} stream ${count === 1 ? "minute" : "minutes"}`;
  }
};

/** Reads the jsonb rule defensively (a row written by hand may not match; the database check makes this rare). */
export function fromStoredRule(value: unknown): {
  kind: RuleKind;
  count: number;
} {
  const r = (value ?? {}) as Record<string, unknown>;
  const kind = (RULE_KINDS as readonly string[]).includes(String(r.kind))
    ? (r.kind as RuleKind)
    : "login";
  const count = Number(r.count);
  return { kind, count: Number.isInteger(count) && count > 0 ? count : 1 };
}

// ---------------------------------------------------------------- moderation

export type AdminRoomRef = {
  id: string;
  countdownId: string;
  countdownTitle: string;
  opensAt: string;
  closesAt: string;
  cheers: number;
};

export type AdminMessage = {
  id: number;
  roomId: string;
  userId: string;
  displayName: string;
  body: string;
  isHidden: boolean;
  createdAt: string;
};

export type AdminMessageList = {
  items: AdminMessage[];
  /** True when older messages exist: ask again with `before` set to the last id. */
  more: boolean;
};

export const MESSAGE_PAGE = 100;

/** "open" while now is inside the room's window, "soon" before it, "closed" after. */
export function roomPhase(
  room: Pick<AdminRoomRef, "opensAt" | "closesAt">,
  now: Date = new Date(),
): "soon" | "open" | "closed" {
  const t = now.getTime();
  if (t < Date.parse(room.opensAt)) return "soon";
  return t <= Date.parse(room.closesAt) ? "open" : "closed";
}
