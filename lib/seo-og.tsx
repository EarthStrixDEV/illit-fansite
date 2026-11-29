// Open Graph images drawn with next/og: a gradient, a white card and text. No photos, so there is nothing to license.
// ImageResponse ships a Latin-only font, so Hangul and other scripts are dropped from the text (see `latinOnly`).
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const INK = "#1e1b3a";
const MUTED = "#5e5a78";
const BUTTER = "#ffe66d";

/** Keeps Latin letters, digits and common punctuation; everything the OG font cannot draw is removed. */
export function latinOnly(text: string): string {
  return text
    .replace(/[^ -ɏ‐-‧]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function clamp(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** A valid `#rrggbb`, else the site's pop pink. */
const hexOr = (hex: string | null | undefined, fallback: string): string =>
  hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : fallback;

export type OgCard = {
  /** Small label above the title, such as "Member" or "Blog". */
  eyebrow: string;
  title: string;
  subtitle?: string | null;
  /** Gradient colors behind the card. */
  from?: string | null;
  to?: string | null;
};

export function renderOgCard(card: OgCard, siteName: string): ImageResponse {
  const title = clamp(latinOnly(card.title) || siteName, 90);
  const subtitle = card.subtitle ? clamp(latinOnly(card.subtitle), 140) : null;
  const size = title.length > 60 ? 56 : title.length > 30 ? 72 : 96;
  const from = hexOr(card.from, "#ff4f9a");
  const to = hexOr(card.to, "#4d7cff");
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: `linear-gradient(135deg, ${from}, ${to})`,
        padding: 56,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#ffffff",
          borderRadius: 40,
          padding: 56,
          color: INK,
        }}
      >
        <div style={{ display: "flex" }}>
          <div
            style={{
              display: "flex",
              background: BUTTER,
              borderRadius: 999,
              padding: "10px 26px",
              fontSize: 30,
              fontWeight: 700,
            }}
          >
            {card.eyebrow}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              fontSize: size,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: -2,
            }}
          >
            {title}
          </div>
          {subtitle ? (
            <div style={{ display: "flex", fontSize: 32, color: MUTED }}>
              {subtitle}
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", fontSize: 26, color: MUTED }}>
          {clamp(latinOnly(siteName), 60)} · not affiliated with BELIFT LAB
        </div>
      </div>
    </div>,
    { ...OG_SIZE },
  );
}
