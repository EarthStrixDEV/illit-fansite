// Types and pure helpers shared by the admin City (spots) API and screen.
import { ctaUrlProblem } from "../hero/admin-view";
import { CITY_SIZE, MODEL_MIME, type SpotLinkType } from "./types";

export { MAX_SPOTS } from "./types";

/** Spots are published or not; the screen treats a stored 'archived' spot as a draft, like Hero slides do. */
export const SPOT_STATUSES = ["draft", "published"] as const;
export type SpotStatus = (typeof SPOT_STATUSES)[number];

export const STATUS_LABEL: Record<SpotStatus, string> = {
  draft: "Draft",
  published: "Published",
};
export const STATUS_TONE: Record<SpotStatus, "ok" | "warn"> = {
  draft: "warn",
  published: "ok",
};

export const NAME_MAX = 60;
export const DESCRIPTION_MAX = 200;
export const COORD_MIN = 0;
export const COORD_MAX = CITY_SIZE;
export const SCALE_MIN = 0.1;
export const SCALE_MAX = 10;
export const COORD_STEP = 0.1;

export const LINK_TYPE_LABEL: Record<SpotLinkType, string> = {
  member: "Member",
  event: "Event",
  post: "Post",
  url: "URL",
};

export const NO_MODEL_HINT = "No model: draws a plain building";

/** A licensed .glb from the Media library, as the model picker lists it. */
export type ModelOption = {
  id: string;
  /** The file name, without its folder. */
  name: string;
  credit: string;
  license: string;
};

export type MemberOption = {
  id: string;
  name: string;
  /** A member's own color is what a house linked to them takes when the spot has none. */
  color: string;
  status: SpotStatus;
};
export type EventOption = {
  id: string;
  title: string;
  /** ISO instant. */
  startsAt: string;
  status: SpotStatus;
};
export type PostOption = { id: string; title: string; status: SpotStatus };

/** What the pickers offer. Drafts are included: an editor may link a spot before the target goes live. */
export type SpotOptions = {
  members: MemberOption[];
  events: EventOption[];
  posts: PostOption[];
  models: ModelOption[];
};

/** A spot as the admin API returns it (JSON-safe). */
export type AdminSpot = {
  id: string;
  name: string;
  description: string | null;
  posX: number;
  posY: number;
  posZ: number;
  scale: number;
  colorHex: string | null;
  modelId: string | null;
  /** The chosen model's facts, even when it lost its license since, so the screen can say so. */
  model: ModelOption | null;
  linkType: SpotLinkType | null;
  linkId: string | null;
  linkUrl: string | null;
  status: SpotStatus;
};

export type AdminSpotList = { items: AdminSpot[]; options: SpotOptions };

/** What the editor sends for create and update. */
export type SpotFields = {
  name: string;
  description: string | null;
  posX: number;
  posY: number;
  posZ: number;
  scale: number;
  colorHex: string | null;
  modelId: string | null;
  linkType: SpotLinkType | null;
  linkId: string | null;
  linkUrl: string | null;
  status: SpotStatus;
};

export type SpotIssue = { field: keyof SpotFields; message: string };

// ---------------------------------------------------------------- rules

const HEX = /^#[0-9A-Fa-f]{6}$/;

const inRange = (v: number, min: number, max: number) => v >= min && v <= max;

/**
 * Keeps only the link part its type uses: a member, event or post link needs `linkId`, a URL link needs `linkUrl`,
 * and no link keeps neither. Run on the whole saved result, so changing the type never leaves a stale target behind.
 */
export function normalizeLink<
  T extends Pick<SpotFields, "linkType" | "linkId" | "linkUrl">,
>(f: T): T {
  if (f.linkType === null) return { ...f, linkId: null, linkUrl: null };
  if (f.linkType === "url") return { ...f, linkId: null };
  return { ...f, linkUrl: null };
}

/**
 * Every problem in the fields that are present. A field left out (`undefined`, as in a PATCH) is not checked, and
 * a rule that needs two fields runs only when both are present. Whether a target exists is the database's to say.
 */
export function spotIssues(f: Partial<SpotFields>): SpotIssue[] {
  const issues: SpotIssue[] = [];
  const add = (field: keyof SpotFields, message: string) =>
    issues.push({ field, message });

  if (f.name !== undefined) {
    const name = f.name.trim();
    if (!name) add("name", "Give the spot a name");
    else if (name.length > NAME_MAX)
      add("name", `Name is longer than ${NAME_MAX} characters`);
  }
  if (f.description && f.description.length > DESCRIPTION_MAX)
    add(
      "description",
      `Description is longer than ${DESCRIPTION_MAX} characters`,
    );

  const coord = (field: "posX" | "posY" | "posZ", label: string) => {
    const v = f[field];
    if (v !== undefined && !inRange(v, COORD_MIN, COORD_MAX))
      add(field, `${label} must be a number from ${COORD_MIN} to ${COORD_MAX}`);
  };
  coord("posX", "x");
  coord("posY", "y");
  coord("posZ", "Height");
  if (f.scale !== undefined && !inRange(f.scale, SCALE_MIN, SCALE_MAX))
    add("scale", `Scale must be a number from ${SCALE_MIN} to ${SCALE_MAX}`);

  if (f.colorHex && !HEX.test(f.colorHex))
    add("colorHex", "Use a color like #B8C8FF, or leave it empty");

  if (f.linkUrl && (f.linkType === undefined || f.linkType === "url")) {
    const problem = ctaUrlProblem(f.linkUrl);
    if (problem) add("linkUrl", problem);
  }

  if (f.status === "published" && f.linkType !== undefined) {
    if (f.linkType === "url" && !f.linkUrl)
      add(
        "linkUrl",
        "Add the link, or set the link type to None before publishing",
      );
    else if (f.linkType && f.linkType !== "url" && !f.linkId)
      add(
        "linkId",
        `Choose the ${LINK_TYPE_LABEL[f.linkType].toLowerCase()} this spot links to, or set the link type to None before publishing`,
      );
  }
  return issues;
}

/** Why this media file cannot be the model of a spot, or null. */
export function modelProblem(file: {
  mimeType: string;
  license: string;
}): string | null {
  if (file.mimeType !== MODEL_MIME)
    return "That file is not a .glb model. Pick a model from the library.";
  if (file.license === "todo")
    return "That model has no license yet. Set its license on the Media page, or pick another.";
  return null;
}

// ---------------------------------------------------------------- labels

const dayOf = (iso: string) => iso.slice(0, 10);

/** The member, event or post a link points at, or undefined for a URL link, no link, or a target that is gone. */
export function linkTarget(
  link: Pick<AdminSpot, "linkType" | "linkId">,
  options: Pick<SpotOptions, "members" | "events" | "posts">,
): MemberOption | EventOption | PostOption | undefined {
  switch (link.linkType) {
    case "member":
      return options.members.find((m) => m.id === link.linkId);
    case "event":
      return options.events.find((e) => e.id === link.linkId);
    case "post":
      return options.posts.find((p) => p.id === link.linkId);
    default:
      return undefined;
  }
}

/** What names the spot's link target in a list row, or a stand-in when it is gone. */
export function linkLabel(
  spot: Pick<AdminSpot, "linkType" | "linkId" | "linkUrl">,
  options: Pick<SpotOptions, "members" | "events" | "posts">,
): string {
  const kind = spot.linkType;
  if (kind === null) return "No link";
  const prefix = LINK_TYPE_LABEL[kind];
  if (kind === "url")
    return spot.linkUrl ? `URL: ${spot.linkUrl}` : "URL: not set";
  if (!spot.linkId) return `${prefix}: not chosen`;
  const target = linkTarget(spot, options);
  if (!target) return `${prefix}: missing`;
  const name = "name" in target ? target.name : target.title;
  return `${prefix}: ${name}`;
}

/** The label of one option in a target picker. */
export const memberLabel = (m: MemberOption) =>
  m.status === "published" ? m.name : `${m.name} (draft)`;
export const eventLabel = (e: EventOption) =>
  `${e.title} · ${dayOf(e.startsAt)}${e.status === "published" ? "" : " (draft)"}`;
export const postLabel = (p: PostOption) =>
  p.status === "published" ? p.title : `${p.title} (draft)`;
export const modelLabel = (m: ModelOption) => `${m.name} · ${m.credit}`;

/**
 * Something that keeps a published spot from showing as the editor expects, or null: its link target is not
 * published (the live city leaves the link out), or its model lost its license (the live city draws a plain building).
 */
export function spotWarning(
  spot: AdminSpot,
  options: Pick<SpotOptions, "members" | "events" | "posts">,
): string | null {
  if (spot.status !== "published") return null;
  if (spot.model?.license === "todo") return "Model hidden: no license";
  if (
    spot.linkType &&
    spot.linkType !== "url" &&
    linkTarget(spot, options)?.status !== "published"
  )
    return "Link hidden: target is not published";
  return null;
}

/** Same words the list shows for the model column. */
export const modelColumn = (spot: Pick<AdminSpot, "model">) =>
  spot.model ? spot.model.name : "No model";

/** Same order the API lists spots in: by name, then id. */
export const sortSpots = (items: AdminSpot[]): AdminSpot[] =>
  [...items].sort(
    (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );

// ---------------------------------------------------------------- map

/** The map draws this much empty margin around the 0..CITY_SIZE grid so dots on the edge stay whole. */
export const MAP_PAD = 0.6;
export const MAP_SPAN = CITY_SIZE + 2 * MAP_PAD;

/** Round to the 0.1 grid step the editor uses, so a click on the map gives a tidy number. */
export const roundTenth = (v: number) => Math.round(v * 10) / 10;

/** Where a pointer at (px, py) inside a map square of `size` pixels lands on the 0..CITY_SIZE grid, to 0.1. */
export function gridPoint(
  px: number,
  py: number,
  size: number,
): { x: number; y: number } {
  const clamp = (v: number) => Math.min(COORD_MAX, Math.max(COORD_MIN, v));
  const at = (p: number) => clamp(roundTenth((p / size) * MAP_SPAN - MAP_PAD));
  return { x: at(px), y: at(py) };
}
