/** The city grid the spots sit on: x and y run from 0 to CITY_SIZE (same numbers as the home page drawing). */
export const CITY_SIZE = 10;
export const MAX_SPOTS = 40;

export const LINK_TYPES = ["member", "event", "post", "url"] as const;
export type SpotLinkType = (typeof LINK_TYPES)[number];

/** A model (.glb) file's mime type as stored in `media.mime_type`. */
export const MODEL_MIME = "model/gltf-binary";

/** Neutral color for a plain building with no color of its own and no member behind it. */
export const DEFAULT_SPOT_COLOR = "#B8C8FF";

/** Where a tooltip sends the visitor. Only built from published targets, so a link never leads to a 404. */
export type SpotLink = { href: string; label: string; external: boolean };

/** One spot as the public city draws it. JSON-safe: it crosses from the server page to the canvas. */
export type CitySpot = {
  id: string;
  name: string;
  description: string | null;
  /** Ground x, ground y and height above ground, in city units. */
  position: [number, number, number];
  scale: number;
  /** Hex color of the plain building (own color, else the linked member's color, else the default). */
  color: string;
  /** A licensed .glb from Media, or null for a plain building. */
  modelUrl: string | null;
  link: SpotLink | null;
};

/** Path for a link target, or null when the target is missing or unpublished. */
export function spotLink(input: {
  type: SpotLinkType | null;
  url: string | null;
  member?: { slug: string; name: string } | null;
  event?: { title: string } | null;
  post?: { slug: string; title: string } | null;
}): SpotLink | null {
  switch (input.type) {
    case "member":
      return input.member
        ? {
            href: `/members/${input.member.slug}`,
            label: `Meet ${input.member.name}`,
            external: false,
          }
        : null;
    case "event":
      return input.event
        ? { href: "/schedule", label: input.event.title, external: false }
        : null;
    case "post":
      return input.post
        ? {
            href: `/blog/${input.post.slug}`,
            label: input.post.title,
            external: false,
          }
        : null;
    case "url": {
      if (!input.url) return null;
      try {
        const relative =
          input.url.startsWith("/") && !input.url.startsWith("//");
        if (relative)
          return { href: input.url, label: "Open", external: false };
        const u = new URL(input.url);
        if (u.protocol === "http:" || u.protocol === "https:")
          return { href: input.url, label: "Open", external: true };
      } catch {
        // fall through
      }
      return null;
    }
    default:
      return null;
  }
}

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** The plain building's color: its own, else the linked member's, else the neutral default. */
export function spotColor(own: string | null, memberColor?: string | null) {
  if (own && HEX.test(own)) return own;
  if (memberColor && HEX.test(memberColor)) return memberColor;
  return DEFAULT_SPOT_COLOR;
}
