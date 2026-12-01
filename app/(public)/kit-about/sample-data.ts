// Sample data for the dev-only /kit-about preview. The 12 releases and their dates are the ones on the IllitMusic
// artboard (lead tracks only where the artboard names one); the two tour stops use the dates on the IllitSchedule
// artboard at 18:00 venue time, and a third stop is invented to show a run across a month end. The source links are
// example.com, the social links point at each site's front page (no handles), and the page text says it is a sample.
// Nothing here is real content.
import type { AboutData, AboutRelease } from "@/lib/about/public-types";
import type { AboutSettings } from "@/components/about/AboutView";
import type { AlbumType } from "@/lib/music/types";
import { DEFAULT_FOOTER_TEXT } from "@/lib/site";
import { zonedToUtc } from "@/lib/time";

/** The preview's "today", fixed so screenshots stay the same. */
export const SAMPLE_TODAY = "2026-12-01";

const release = (
  slug: string,
  title: string,
  albumType: AlbumType,
  releaseDate: string,
  leadTrack: string | null = null,
): AboutRelease => ({ slug, title, albumType, releaseDate, leadTrack });

const RELEASES: AboutRelease[] = [
  release("i-got-your-back", "I Got Your Back", "japanese_single", "2026-07-26", "I Got Your Back"),
  release("iconic-by-mistake", "Iconic by Mistake", "collab_ost", "2026-06-12"),
  release("mamihlapinatapai", "Mamihlapinatapai", "mini_album", "2026-04-30", "It’s Me"),
  release("sunday-morning", "Sunday Morning", "japanese_single", "2026-01-13"),
  release("not-cute-anymore", "Not Cute Anymore", "single_album", "2025-11-24", "Not Cute Anymore"),
  release("secret-quest", "Secret Quest", "collab_ost", "2025-11-04"),
  release("toki-yo-tomare", "Toki Yo Tomare", "japanese_single", "2025-09-01", "Toki Yo Tomare"),
  release("bomb", "bomb", "mini_album", "2025-06-16", "Do the Dance"),
  release("almond-chocolate", "Almond Chocolate", "japanese_single", "2025-02-14", "Almond Chocolate"),
  release("baby-its-both", "Baby It’s Both", "collab_ost", "2024-11-22"),
  release("ill-like-you", "I’ll Like You", "mini_album", "2024-10-21", "Cherish (My Love)"),
  release("super-real-me", "Super Real Me", "mini_album", "2024-03-25", "Magnetic"),
]; // prettier-ignore

const show = (date: string, zone: string) =>
  zonedToUtc(date, "18:00", zone).toISOString();

const EVENTS: AboutData["events"] = [
  {
    id: "sample-event-seoul",
    title: "Press Start 2026",
    eventType: "concert",
    city: "Seoul",
    sourceUrl: "https://example.com/notice/seoul",
    shows: [show("2026-03-14", "Asia/Seoul"), show("2026-03-15", "Asia/Seoul")],
    timeUnknown: false,
    timeZone: "Asia/Seoul",
  },
  {
    id: "sample-event-tokyo",
    title: "Press Start 2026",
    eventType: "concert",
    city: "Tokyo",
    sourceUrl: "https://example.com/notice/tokyo",
    shows: [
      show("2026-07-23", "Asia/Tokyo"),
      show("2026-07-25", "Asia/Tokyo"),
      show("2026-07-26", "Asia/Tokyo"),
    ],
    timeUnknown: false,
    timeZone: "Asia/Tokyo",
  },
  {
    // Invented: a run that crosses a month end.
    id: "sample-event-festival",
    title: "Sample Festival",
    eventType: "festival",
    city: "Seoul",
    sourceUrl: null,
    shows: [show("2026-08-31", "Asia/Seoul"), show("2026-09-01", "Asia/Seoul")],
    timeUnknown: false,
    timeZone: "Asia/Seoul",
  },
]; // prettier-ignore

const SAMPLE_BODY = `*Sample text for the preview. On the real page this comes from the About page in the CMS.*

This is where the editors tell the story behind the name, the fan team and how to get in touch.

## Credits

Written by the sample fan team.

## Contact

Write to [sample@example.com](mailto:sample@example.com).
`;

export function sampleAbout(): AboutData {
  return {
    page: { title: "About ILLIT (sample)", bodyMd: SAMPLE_BODY },
    memberCount: 5,
    releases: RELEASES,
    events: EVENTS,
  };
}

/** What the page shows when nothing has been published yet. */
export function emptyAbout(): AboutData {
  return { page: null, memberCount: 0, releases: [], events: [] };
}

export const SAMPLE_SETTINGS: AboutSettings = {
  site_name: "ILLIT Fan Site",
  social_links: [
    { label: "BELIFT LAB (official)", url: "https://beliftlab.com/artist/profile/Illit" },
    { label: "Instagram", url: "https://www.instagram.com/" },
    { label: "X", url: "https://x.com/" },
    { label: "YouTube", url: "https://www.youtube.com/" },
    { label: "Weverse", url: "https://weverse.io/" },
  ],
  fandom: {
    name: "GLLIT",
    name_native: "글릿",
    color: "#FF8CC0",
    debut_date: "2024-03-25",
  },
  footer: { text: DEFAULT_FOOTER_TEXT },
}; // prettier-ignore
