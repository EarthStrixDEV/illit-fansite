// Seed data and the seed routine. scripts/seed.ts runs it on the owner connection; tests run it on PGlite.
// Safe to rerun: existing rows (by slug or key) are left alone, so CMS edits are not overwritten.
//
// Everything is seeded as draft. Facts carry no source_url yet; fill sources in the CMS before publishing.
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import {
  albums,
  memberFacts,
  members,
  siteSettings,
  tracks,
} from "../lib/db/schema";
import type * as schema from "../lib/db/schema";

type SeedDb = PgDatabase<PgQueryResultHKT, typeof schema>;

const MEMBERS = [
  {
    slug: "yunah",
    stageName: "Yunah",
    nameNative: "윤아",
    birthDate: "2004-01-15",
    colorHex: "#FFB3D1",
    fact: "Sang in the Chungju MBC Children's Choir; trained the longest, about six years",
  },
  {
    slug: "minju",
    stageName: "Minju",
    nameNative: "민주",
    birthDate: "2004-05-11",
    colorHex: "#B8C8FF",
    fact: "Trained at YG Entertainment about three years before joining Belift Lab in 2021",
  },
  {
    slug: "moka",
    stageName: "Moka",
    nameNative: "모카 · もか",
    birthDate: "2004-10-08",
    colorHex: "#FFD9A8",
    fact: "Built early experience in dance competitions and crews",
  },
  {
    slug: "wonhee",
    stageName: "Wonhee",
    nameNative: "원희",
    birthDate: "2007-06-26",
    colorHex: "#A8EBD9",
    fact: "Scouted near Seoul Express Bus Terminal",
  },
  {
    slug: "iroha",
    stageName: "Iroha",
    nameNative: "이로하 · いろは",
    birthDate: "2008-02-04",
    colorHex: "#E0C4FF",
    fact: "Started dancing very young; moved to Korea at 11 to train",
  },
];

const ALBUMS = [
  {
    slug: "super-real-me",
    title: "Super Real Me",
    albumType: "ep",
    releaseDate: "2024-03-25",
    lead: "Magnetic",
    themeFrom: "#FFE3EE",
    themeTo: "#FF8CC0",
  },
  {
    slug: "ill-like-you",
    title: "I'll Like You",
    albumType: "ep",
    releaseDate: "2024-10-21",
    lead: "Cherish (My Love)",
    themeFrom: "#FFE3EE",
    themeTo: "#B8C8FF",
  },
  {
    slug: "bomb",
    title: "bomb",
    albumType: "ep",
    releaseDate: "2025-06-16",
    lead: "Do the Dance",
    themeFrom: "#FFF6C2",
    themeTo: "#FFE66D",
  },
  {
    slug: "not-cute-anymore",
    title: "Not Cute Anymore",
    albumType: "single",
    releaseDate: "2025-11-24",
    lead: "Not Cute Anymore",
    themeFrom: "#DCE6FF",
    themeTo: "#4D7CFF",
  },
  {
    slug: "mamihlapinatapai",
    title: "Mamihlapinatapai",
    albumType: "ep",
    releaseDate: "2026-04-30",
    lead: "It's Me",
    themeFrom: "#DDF7F1",
    themeTo: "#8BE8D4",
  },
];

const AI_PROMPT = [
  "You write a short daily draft for the unofficial ILLIT fan blog.",
  "Use only the facts in the context you are given (the next event and the latest release).",
  "Never invent member quotes, interviews, or facts that are not in the context. If the context lacks something, leave it out.",
  "Keep it warm and under 300 words. Markdown with one H1. Do not claim to speak for the group or BELIFT LAB.",
].join(" ");

const SETTINGS: Record<string, unknown> = {
  site_name: "ILLIT Fan Site",
  social_links: [
    {
      label: "BELIFT LAB (official)",
      url: "https://beliftlab.com/artist/profile/Illit",
    },
  ],
  nav: [
    { label: "Home", href: "/" },
    { label: "Members", href: "/members" },
    { label: "Music", href: "/music" },
    { label: "Photo", href: "/photo" },
    { label: "Blog", href: "/blog" },
    { label: "Game", href: "/game" },
    { label: "Schedule", href: "/schedule" },
    { label: "Mini City", href: "/city" },
    { label: "About", href: "/about" },
    { label: "Fan", href: "/fan" },
  ],
  footer: { text: "Unofficial fan site. Not affiliated with BELIFT LAB." },
  ai_prompt: AI_PROMPT,
  fandom: {
    name: "GLLIT",
    name_native: "글릿",
    color: "#FF8CC0",
    debut_date: "2024-03-25",
  },
  photo_layout: "mosaic",
};

export async function seed(db: SeedDb) {
  const newMembers = await db
    .insert(members)
    .values(
      MEMBERS.map((m, i) => ({
        slug: m.slug,
        stageName: m.stageName,
        nameNative: m.nameNative,
        birthDate: m.birthDate,
        colorHex: m.colorHex,
        sortOrder: i,
      })),
    )
    .onConflictDoNothing({ target: members.slug })
    .returning({ id: members.id, slug: members.slug });
  const factBySlug = new Map(MEMBERS.map((m) => [m.slug, m.fact]));
  if (newMembers.length) {
    await db.insert(memberFacts).values(
      newMembers.map((m) => ({
        memberId: m.id,
        label: "Background",
        value: factBySlug.get(m.slug)!,
      })),
    );
  }

  const newAlbums = await db
    .insert(albums)
    .values(
      ALBUMS.map((a) => ({
        slug: a.slug,
        title: a.title,
        albumType: a.albumType,
        releaseDate: a.releaseDate,
        themeFrom: a.themeFrom,
        themeTo: a.themeTo,
      })),
    )
    .onConflictDoNothing({ target: albums.slug })
    .returning({ id: albums.id, slug: albums.slug });
  const leadBySlug = new Map(ALBUMS.map((a) => [a.slug, a.lead]));
  if (newAlbums.length) {
    await db.insert(tracks).values(
      newAlbums.map((a) => ({
        albumId: a.id,
        trackNo: 1,
        title: leadBySlug.get(a.slug)!,
        isTitleTrack: true,
      })),
    );
  }

  await db
    .insert(siteSettings)
    .values(Object.entries(SETTINGS).map(([key, value]) => ({ key, value })))
    .onConflictDoNothing({ target: siteSettings.key });

  return { members: newMembers.length, albums: newAlbums.length };
}
