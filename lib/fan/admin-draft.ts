// The Fan Club editors' form state and the rules around it. Pure, so it is easy to test and has no React in it.
import { fromLocalInput, toLocalInput } from "@/lib/blog/admin-view";
import type { CountdownBody, ItemBody, PhotocardBody } from "./admin-client";
import {
  DEFAULT_SLOW_MODE,
  countdownIssues,
  itemIssues,
  photocardIssues,
  publishProblem,
  roomIssues,
  type AdminCountdown,
  type AdminPhotocard,
  type AdminRoom,
  type AdminRoomItem,
  type CountdownKind,
  type FanStatus,
  type RoomFields,
  type RuleKind,
} from "./admin-view";

type Errors<K extends string> = Partial<Record<K, string>> & { any: boolean };

const finish = <K extends string>(errors: Errors<K>): Errors<K> => {
  errors.any = Object.keys(errors).some((k) => k !== "any" && errors[k as K]);
  return errors;
};

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- countdown

export type TeaserDraft = {
  /** A stable key for the list; not sent. */
  key: string;
  label: string;
  /** `datetime-local` value in Bangkok time, or "". */
  unlock: string;
  mediaId: string;
};

export type CountdownDraft = {
  title: string;
  kind: CountdownKind;
  /** `datetime-local` value in Bangkok time, or "". */
  target: string;
  albumId: string;
  teasers: TeaserDraft[];
  status: FanStatus;
};

export const emptyCountdown = (): CountdownDraft => ({
  title: "",
  kind: "comeback",
  target: "",
  albumId: "",
  teasers: [],
  status: "draft",
});

export const countdownToDraft = (c: AdminCountdown): CountdownDraft => ({
  title: c.title,
  kind: c.kind,
  target: toLocalInput(c.targetAt),
  albumId: c.albumId ?? "",
  teasers: c.teasers.map((t, i) => ({
    key: `t${i}`,
    label: t.label,
    unlock: toLocalInput(t.unlockAt),
    mediaId: t.mediaId,
  })),
  status: c.status,
});

/** The request body, or null while the target or a teaser time is not a real time. */
export function countdownBody(d: CountdownDraft): CountdownBody | null {
  const targetAt = fromLocalInput(d.target);
  if (!targetAt) return null;
  const teasers = d.teasers.map((t) => ({
    label: t.label.trim(),
    unlockAt: fromLocalInput(t.unlock),
    mediaId: t.mediaId,
  }));
  if (teasers.some((t) => !t.unlockAt)) return null;
  return {
    title: d.title.trim(),
    kind: d.kind,
    targetAt,
    albumId: d.albumId || null,
    teasers: teasers as CountdownBody["teasers"],
    status: d.status,
  };
}

export const countdownDirty = (a: CountdownDraft, b: CountdownDraft) =>
  !same(
    { ...a, teasers: a.teasers.map(({ key: _k, ...t }) => t) },
    { ...b, teasers: b.teasers.map(({ key: _k, ...t }) => t) },
  );

export type CountdownErrors = Errors<
  "title" | "target" | "teasers" | "albumId"
>;

/** The same rules the API applies, so most mistakes are caught before a request. */
export function validateCountdown(
  d: CountdownDraft,
  now: Date = new Date(),
): CountdownErrors {
  const errors = { any: false } as CountdownErrors;
  const targetAt = fromLocalInput(d.target);

  if (!d.target) errors.target = "Choose the date and time";
  else if (!targetAt) errors.target = "Use a valid date and time";

  const unlocks = d.teasers.map((t) => fromLocalInput(t.unlock));
  const issues = countdownIssues({
    title: d.title,
    teasers: d.teasers.map((t, i) => ({
      label: t.label,
      unlockAt: unlocks[i] ?? "",
      mediaId: t.mediaId,
    })),
  });
  for (const { field, message } of issues) {
    if (field === "teasers") errors.teasers ??= message;
    else if (field === "title") errors.title ??= message;
  }
  if (targetAt)
    errors.target ??=
      publishProblem({ status: d.status, title: d.title, targetAt }, now) ??
      undefined;
  return finish(errors);
}

// ---------------------------------------------------------------- live room

export type RoomDraft = {
  opens: string;
  closes: string;
  /** Typed number; "" while empty. */
  slow: string;
};

export const emptyRoom = (): RoomDraft => ({
  opens: "",
  closes: "",
  slow: String(DEFAULT_SLOW_MODE),
});

export const roomToDraft = (r: AdminRoom | null): RoomDraft =>
  r
    ? {
        opens: toLocalInput(r.opensAt),
        closes: toLocalInput(r.closesAt),
        slow: String(r.slowModeSec),
      }
    : emptyRoom();

const HOUR_MS = 3_600_000;

/** Where a new room starts: open one hour before the countdown's target, close one hour after. */
export function suggestRoom(targetAt: string): RoomDraft {
  const t = Date.parse(targetAt);
  return {
    opens: toLocalInput(new Date(t - HOUR_MS).toISOString()),
    closes: toLocalInput(new Date(t + HOUR_MS).toISOString()),
    slow: String(DEFAULT_SLOW_MODE),
  };
}

export function roomBody(d: RoomDraft): RoomFields | null {
  const opensAt = fromLocalInput(d.opens);
  const closesAt = fromLocalInput(d.closes);
  const slowModeSec = Number(d.slow);
  if (!opensAt || !closesAt || d.slow.trim() === "") return null;
  return { opensAt, closesAt, slowModeSec };
}

export const roomDirty = (a: RoomDraft, b: RoomDraft) => !same(a, b);

export type RoomErrors = Errors<"opens" | "closes" | "slow">;

export function validateRoom(d: RoomDraft): RoomErrors {
  const errors = { any: false } as RoomErrors;
  if (!d.opens) errors.opens = "Choose when the room opens";
  else if (!fromLocalInput(d.opens)) errors.opens = "Use a valid date and time";
  if (!d.closes) errors.closes = "Choose when the room closes";
  else if (!fromLocalInput(d.closes))
    errors.closes = "Use a valid date and time";
  const body = roomBody(d);
  if (d.slow.trim() === "" || !Number.isFinite(Number(d.slow)))
    errors.slow = "Enter the seconds between messages";
  for (const { field, message } of roomIssues({
    opensAt: body?.opensAt,
    closesAt: body?.closesAt,
    slowModeSec: d.slow.trim() === "" ? undefined : Number(d.slow),
  })) {
    const key =
      field === "opensAt" ? "opens" : field === "closesAt" ? "closes" : "slow";
    errors[key] ??= message;
  }
  return finish(errors);
}

// ---------------------------------------------------------------- photocard

export type CardDraft = {
  albumId: string;
  memberId: string;
  version: string;
  imageId: string;
  /** Typed number. */
  sortOrder: string;
  status: FanStatus;
};

export const emptyCard = (albumId = ""): CardDraft => ({
  albumId,
  memberId: "",
  version: "A",
  imageId: "",
  sortOrder: "0",
  status: "draft",
});

export const cardToDraft = (c: AdminPhotocard): CardDraft => ({
  albumId: c.albumId,
  memberId: c.memberId,
  version: c.version,
  imageId: c.imageId ?? "",
  sortOrder: String(c.sortOrder),
  status: c.status,
});

export function cardBody(d: CardDraft): PhotocardBody | null {
  if (!d.albumId || !d.memberId || d.sortOrder.trim() === "") return null;
  return {
    albumId: d.albumId,
    memberId: d.memberId,
    version: d.version.trim(),
    imageId: d.imageId || null,
    sortOrder: Number(d.sortOrder),
    status: d.status,
  };
}

export const cardDirty = (a: CardDraft, b: CardDraft) => !same(a, b);

export type CardErrors = Errors<
  "albumId" | "memberId" | "version" | "sortOrder"
>;

export function validateCard(d: CardDraft): CardErrors {
  const errors = { any: false } as CardErrors;
  if (!d.albumId) errors.albumId = "Choose an album";
  if (!d.memberId) errors.memberId = "Choose a member";
  for (const { field, message } of photocardIssues({
    version: d.version,
    sortOrder: d.sortOrder.trim() === "" ? 0 : Number(d.sortOrder),
  }))
    errors[field] ??= message;
  return finish(errors);
}

// ---------------------------------------------------------------- room item

export type ItemDraft = {
  slug: string;
  name: string;
  ruleKind: RuleKind;
  /** Typed number. */
  ruleCount: string;
  modelId: string;
  status: FanStatus;
};

export const emptyItem = (): ItemDraft => ({
  slug: "",
  name: "",
  ruleKind: "login",
  ruleCount: "1",
  modelId: "",
  status: "draft",
});

export const itemToDraft = (i: AdminRoomItem): ItemDraft => ({
  slug: i.slug,
  name: i.name,
  ruleKind: i.ruleKind,
  ruleCount: String(i.ruleCount),
  modelId: i.modelId ?? "",
  status: i.status,
});

export function itemBody(d: ItemDraft): ItemBody | null {
  if (d.ruleCount.trim() === "") return null;
  return {
    slug: d.slug.trim(),
    name: d.name.trim(),
    ruleKind: d.ruleKind,
    ruleCount: Number(d.ruleCount),
    modelId: d.modelId || null,
    status: d.status,
  };
}

export const itemDirty = (a: ItemDraft, b: ItemDraft) => !same(a, b);

export type ItemErrors = Errors<"slug" | "name" | "ruleKind" | "ruleCount">;

export function validateItem(d: ItemDraft): ItemErrors {
  const errors = { any: false } as ItemErrors;
  if (d.ruleCount.trim() === "") errors.ruleCount = "Enter a count";
  for (const { field, message } of itemIssues({
    slug: d.slug.trim(),
    name: d.name,
    ruleKind: d.ruleKind,
    ruleCount: d.ruleCount.trim() === "" ? 1 : Number(d.ruleCount),
  }))
    errors[field] ??= message;
  return finish(errors);
}
