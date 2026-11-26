// The editor's form state and the rules around it. Pure, so it is easy to test and has no React in it.
import {
  COLOR_RE,
  SLUG_RE,
  type AdminMember,
  type MemberStatus,
  completeness,
  type Completeness,
} from "@/lib/members/admin-view";

export type PickedImage = { id: string; url: string };

export type DraftFact = {
  /** Only for React keys; never sent. */
  key: string;
  label: string;
  value: string;
  sourceUrl: string;
};

export type MemberDraft = {
  slug: string;
  /** Once the slug was typed (or the member exists) the stage name no longer rewrites it. */
  slugTouched: boolean;
  stageName: string;
  nameNative: string;
  realName: string;
  birthDate: string;
  nationality: string;
  /** Comma-separated in the form, an array in the API. */
  positionText: string;
  colorHex: string;
  bio: string;
  avatar: PickedImage | null;
  cover: PickedImage | null;
  status: MemberStatus;
  facts: DraftFact[];
};

/** What POST and PATCH take. */
export type MemberBody = {
  slug: string;
  stageName: string;
  nameNative: string;
  realName: string;
  birthDate: string | null;
  nationality: string;
  position: string[];
  colorHex: string;
  bio: string;
  avatarId: string | null;
  coverId: string | null;
  status: MemberStatus;
  facts: { label: string; value: string; sourceUrl: string }[];
};

let factSeq = 0;
export const newFactKey = () => `new-${(factSeq += 1)}`;

export function emptyFact(label = ""): DraftFact {
  return { key: newFactKey(), label, value: "", sourceUrl: "" };
}

export const DEFAULT_COLOR = "#B8C8FF";

export function emptyDraft(): MemberDraft {
  return {
    slug: "",
    slugTouched: false,
    stageName: "",
    nameNative: "",
    realName: "",
    birthDate: "",
    nationality: "",
    positionText: "",
    colorHex: DEFAULT_COLOR,
    bio: "",
    avatar: null,
    cover: null,
    status: "draft",
    facts: [],
  };
}

export function toDraft(m: AdminMember): MemberDraft {
  return {
    slug: m.slug,
    slugTouched: true,
    stageName: m.stageName,
    nameNative: m.nameNative ?? "",
    realName: m.realName ?? "",
    birthDate: m.birthDate ?? "",
    nationality: m.nationality ?? "",
    positionText: m.position.join(", "),
    colorHex: m.colorHex,
    bio: m.bio ?? "",
    avatar:
      m.avatarId && m.avatarUrl ? { id: m.avatarId, url: m.avatarUrl } : null,
    cover: m.coverId && m.coverUrl ? { id: m.coverId, url: m.coverUrl } : null,
    status: m.status,
    facts: m.facts.map((f) => ({
      key: f.id,
      label: f.label,
      value: f.value,
      sourceUrl: f.sourceUrl ?? "",
    })),
  };
}

export const parsePositions = (text: string) =>
  text
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

const isBlankFact = (f: DraftFact) =>
  !f.label.trim() && !f.value.trim() && !f.sourceUrl.trim();

/** The request body for a draft. Blank fact rows are dropped, so adding an empty row is not a change. */
export function toBody(d: MemberDraft): MemberBody {
  return {
    slug: d.slug.trim(),
    stageName: d.stageName.trim(),
    nameNative: d.nameNative.trim(),
    realName: d.realName.trim(),
    birthDate: d.birthDate.trim() || null,
    nationality: d.nationality.trim(),
    position: parsePositions(d.positionText),
    colorHex: d.colorHex.trim(),
    bio: d.bio.trim(),
    avatarId: d.avatar?.id ?? null,
    coverId: d.cover?.id ?? null,
    status: d.status,
    facts: d.facts
      .filter((f) => !isBlankFact(f))
      .map((f) => ({
        label: f.label.trim(),
        value: f.value.trim(),
        sourceUrl: f.sourceUrl.trim(),
      })),
  };
}

export const isDirty = (draft: MemberDraft, baseline: MemberDraft) =>
  JSON.stringify(toBody(draft)) !== JSON.stringify(toBody(baseline));

export function draftCompleteness(d: MemberDraft): Completeness {
  const b = toBody(d);
  return completeness({
    ...b,
    nameNative: b.nameNative || null,
    birthDate: b.birthDate,
    nationality: b.nationality || null,
    realName: b.realName || null,
    bio: b.bio || null,
    avatarId: b.avatarId,
    facts: b.facts.map((f) => ({ sourceUrl: f.sourceUrl || null })),
  });
}

function isHttpUrl(v: string) {
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function isRealDate(v: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return (
    d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3])
  );
}

export type FactErrors = { label?: string; value?: string; sourceUrl?: string };

export type DraftErrors = {
  stageName?: string;
  slug?: string;
  birthDate?: string;
  colorHex?: string;
  /** By fact key. */
  facts: Record<string, FactErrors>;
  /** Saved facts that still have no source URL: they block publishing. */
  unsourced: number;
  /** Set when the member is (or is about to be) published while a fact has no source. */
  publish?: string;
  /** Any field error at all, including publish. */
  any: boolean;
};

export function validate(d: MemberDraft): DraftErrors {
  const errors: DraftErrors = { facts: {}, unsourced: 0, any: false };
  if (!d.stageName.trim()) errors.stageName = "Stage name is required";
  if (!d.slug.trim()) errors.slug = "Slug is required";
  else if (!SLUG_RE.test(d.slug.trim()))
    errors.slug = "Use lowercase letters, numbers and single hyphens";
  if (d.birthDate.trim() && !isRealDate(d.birthDate.trim()))
    errors.birthDate = "Use a valid date";
  if (!COLOR_RE.test(d.colorHex.trim()))
    errors.colorHex = "Use a color like #FFB3D1";

  for (const f of d.facts) {
    if (isBlankFact(f)) continue;
    const fe: FactErrors = {};
    if (!f.label.trim()) fe.label = "Label is required";
    if (!f.value.trim()) fe.value = "Value is required";
    const src = f.sourceUrl.trim();
    if (!src) errors.unsourced += 1;
    else if (!isHttpUrl(src)) fe.sourceUrl = "Must be an http(s) URL";
    if (Object.keys(fe).length) errors.facts[f.key] = fe;
  }

  if (d.status === "published" && errors.unsourced > 0)
    errors.publish =
      "Every fact needs a source URL before this member can be published.";

  errors.any =
    !!(
      errors.stageName ||
      errors.slug ||
      errors.birthDate ||
      errors.colorHex ||
      errors.publish
    ) || Object.keys(errors.facts).length > 0;
  return errors;
}
