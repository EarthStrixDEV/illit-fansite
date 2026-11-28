// The Hero slide editor's form state and the rules around it. Pure, so it is easy to test and has no React in it.
import { fromLocalInput, toLocalInput } from "@/lib/blog/admin-view";
import {
  imageProblem,
  slideIssues,
  type AdminSlide,
  type HeroBody,
  type HeroStatus,
  type SlideFields,
} from "@/lib/hero/admin-view";

/** The media file chosen as the slide image. */
export type HeroImage = {
  id: string;
  url: string;
  alt: string | null;
  credit: string;
  license: string;
};

export type HeroDraft = {
  image: HeroImage | null;
  headline: string;
  subline: string;
  ctaLabel: string;
  ctaUrl: string;
  /** `datetime-local` values in Bangkok time, or "". */
  showFrom: string;
  showUntil: string;
  status: HeroStatus;
};

export const emptyDraft = (): HeroDraft => ({
  image: null,
  headline: "",
  subline: "",
  ctaLabel: "",
  ctaUrl: "",
  showFrom: "",
  showUntil: "",
  status: "draft",
});

export const toDraft = (slide: AdminSlide): HeroDraft => ({
  image: {
    id: slide.imageId,
    url: slide.imageUrl,
    alt: slide.imageAlt,
    credit: slide.imageCredit,
    license: slide.imageLicense,
  },
  headline: slide.headline ?? "",
  subline: slide.subline ?? "",
  ctaLabel: slide.ctaLabel ?? "",
  ctaUrl: slide.ctaUrl ?? "",
  showFrom: toLocalInput(slide.showFrom),
  showUntil: toLocalInput(slide.showUntil),
  status: slide.status,
});

const blankToNull = (v: string) => v.trim() || null;

/** The slide fields as the API takes them: trimmed, blank as null, times as ISO instants (null when not a real time). */
function toFields(draft: HeroDraft): SlideFields {
  return {
    headline: blankToNull(draft.headline),
    subline: blankToNull(draft.subline),
    ctaLabel: blankToNull(draft.ctaLabel),
    ctaUrl: blankToNull(draft.ctaUrl),
    showFrom: fromLocalInput(draft.showFrom),
    showUntil: fromLocalInput(draft.showUntil),
  };
}

/** The request body, or null while no image is chosen. */
export function toBody(draft: HeroDraft): HeroBody | null {
  if (!draft.image) return null;
  return { ...toFields(draft), imageId: draft.image.id, status: draft.status };
}

export const isDirty = (a: HeroDraft, b: HeroDraft): boolean =>
  JSON.stringify({ ...a, image: a.image?.id }) !==
  JSON.stringify({ ...b, image: b.image?.id });

export type HeroErrors = Partial<
  Record<"image" | keyof SlideFields, string>
> & {
  /** True when any field has an error. */
  any: boolean;
};

/** The same rules the API applies, so most mistakes are caught before a request. */
export function validate(draft: HeroDraft): HeroErrors {
  const errors: HeroErrors = { any: false };
  const fields = toFields(draft);

  if (!draft.image) errors.image = "Choose an image";
  else {
    const problem = imageProblem(draft.image, draft.status);
    if (problem) errors.image = problem;
  }

  // A time that is typed but cannot be read would otherwise be saved as "no limit".
  if (draft.showFrom && !fields.showFrom)
    errors.showFrom = "Use a valid date and time";
  if (draft.showUntil && !fields.showUntil)
    errors.showUntil = "Use a valid date and time";

  for (const { field, message } of slideIssues(fields))
    errors[field] ??= message;

  errors.any = Object.keys(errors).some(
    (k) => k !== "any" && errors[k as keyof HeroErrors],
  );
  return errors;
}
