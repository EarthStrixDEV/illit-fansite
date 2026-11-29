// The spot editor's form state and the rules around it. Pure, so it is easy to test and has no React in it.
import {
  normalizeLink,
  spotIssues,
  type AdminSpot,
  type SpotFields,
  type SpotStatus,
} from "@/lib/city/admin-view";
import type { SpotLinkType } from "@/lib/city/types";

/** Numbers are kept as typed so a half-typed "1." does not jump around; "" means no model, no link, no color. */
export type CityDraft = {
  name: string;
  description: string;
  posX: string;
  posY: string;
  posZ: string;
  scale: string;
  colorHex: string;
  modelId: string;
  linkType: "" | SpotLinkType;
  linkId: string;
  linkUrl: string;
  status: SpotStatus;
};

/** A new spot starts as a plain draft in the middle of the city. */
export const emptyDraft = (): CityDraft => ({
  name: "",
  description: "",
  posX: "5",
  posY: "5",
  posZ: "0",
  scale: "1",
  colorHex: "",
  modelId: "",
  linkType: "",
  linkId: "",
  linkUrl: "",
  status: "draft",
});

export const toDraft = (s: AdminSpot): CityDraft => ({
  name: s.name,
  description: s.description ?? "",
  posX: String(s.posX),
  posY: String(s.posY),
  posZ: String(s.posZ),
  scale: String(s.scale),
  colorHex: s.colorHex ?? "",
  modelId: s.modelId ?? "",
  linkType: s.linkType ?? "",
  linkId: s.linkId ?? "",
  linkUrl: s.linkUrl ?? "",
  status: s.status,
});

/** "" is not a number (Number("") would be 0), so a blank field fails the range rule instead of saving 0. */
const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

/** The request body: trimmed, blanks as null, and only the link part the chosen link type uses. */
export function toBody(d: CityDraft): SpotFields {
  return normalizeLink({
    name: d.name.trim(),
    description: orNull(d.description),
    posX: num(d.posX),
    posY: num(d.posY),
    posZ: num(d.posZ),
    scale: num(d.scale),
    colorHex: orNull(d.colorHex),
    modelId: orNull(d.modelId),
    linkType: d.linkType === "" ? null : d.linkType,
    linkId: orNull(d.linkId),
    linkUrl: orNull(d.linkUrl),
    status: d.status,
  });
}

export const isDirty = (a: CityDraft, b: CityDraft): boolean =>
  JSON.stringify(a) !== JSON.stringify(b);

export type CityErrors = Partial<Record<keyof SpotFields, string>> & {
  /** True when any field has an error. */
  any: boolean;
};

/** The same rules the API applies (the shared spot rules; the API also checks the model and target exist). */
export function validate(d: CityDraft): CityErrors {
  const errors: CityErrors = { any: false };
  for (const { field, message } of spotIssues(toBody(d)))
    errors[field] ??= message;
  errors.any = Object.keys(errors).some(
    (k) => k !== "any" && errors[k as keyof CityErrors],
  );
  return errors;
}
