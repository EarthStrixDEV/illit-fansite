// Types and pure helpers shared by the admin Releases API and screen (no server code, safe in the browser).
import type { MemberStatus } from "@/lib/members/admin-view";
import type { AlbumType } from "./types";

export type AdminTrack = {
  id: string;
  /** 1..n in the order shown. */
  trackNo: number;
  title: string;
  durationSec: number | null;
  isTitleTrack: boolean;
  spotifyUrl: string | null;
  youtubeUrl: string | null;
  memberIds: string[];
};

/** A release as the list shows it: every album field plus the track count. */
export type AdminAlbumSummary = {
  id: string;
  slug: string;
  title: string;
  albumType: AlbumType;
  /** YYYY-MM-DD; promotional singles may have none. */
  releaseDate: string | null;
  coverId: string | null;
  coverUrl: string | null;
  description: string | null;
  spotifyUrl: string | null;
  /** `#RRGGBB`, both or neither in practice. */
  themeFrom: string | null;
  themeTo: string | null;
  tracklistComplete: boolean;
  status: MemberStatus;
  /** ISO 8601. */
  updatedAt: string;
  trackCount: number;
};

/** One release with its tracks in track order. */
export type AdminAlbum = AdminAlbumSummary & { tracks: AdminTrack[] };

export type AdminAlbumList = { items: AdminAlbumSummary[] };

/** The list row for a release (its tracks are not part of the list). */
export function summaryOf(album: AdminAlbum): AdminAlbumSummary {
  const summary: Partial<AdminAlbum> = { ...album };
  delete summary.tracks;
  return summary as AdminAlbumSummary;
}

/** CSS background for a release swatch: the theme gradient, a single color, or null. */
export function themeGradient(
  from: string | null,
  to: string | null,
): string | null {
  if (from && to) return `linear-gradient(135deg, ${from}, ${to})`;
  const one = from ?? to;
  return one ? `linear-gradient(135deg, ${one}, ${one})` : null;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** `2025-06-16` becomes `Jun 16, 2025`; no date is "No date". */
export function formatReleaseDate(iso: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return "No date";
  return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}
