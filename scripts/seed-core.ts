// Seed data and the seed routine. scripts/seed.ts runs it on the owner connection; tests run it on PGlite.
// Safe to rerun: existing rows (by slug or key) are left alone, so CMS edits are not overwritten.
//
// Everything is seeded as draft. Facts carry no source_url yet; fill sources in the CMS before publishing.
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { DEFAULT_FOOTER_TEXT, DEFAULT_NAV } from "../lib/site";
import { desc } from "drizzle-orm";
import { nextAnniversary } from "../lib/time";
import {
  albums,
  citySpots,
  countdowns,
  photocards,
  roomItems,
  memberFacts,
  members,
  siteSettings,
  tags,
  tracks,
} from "../lib/db/schema";
import { BLOG_TAGS } from "../lib/blog/types";
import type * as schema from "../lib/db/schema";

type SeedDb = PgDatabase<PgQueryResultHKT, typeof schema>;

const MEMBERS = [
  {
    slug: "yunah",
    stageName: "Yunah",
    nameNative: "ìœ¤ì•„",
    birthDate: "2004-01-15",
    colorHex: "#FFB3D1",
    fact: "Sang in the Chungju MBC Children's Choir; trained the longest, about six years",
  },
  {
    slug: "minju",
    stageName: "Minju",
    nameNative: "ë¯¼ì£¼",
    birthDate: "2004-05-11",
    colorHex: "#B8C8FF",
    fact: "Trained at YG Entertainment about three years before joining Belift Lab in 2021",
  },
  {
    slug: "moka",
    stageName: "Moka",
    nameNative: "ëª¨ì¹´ Â· ã‚‚ã‹",
    birthDate: "2004-10-08",
    colorHex: "#FFD9A8",
    fact: "Built early experience in dance competitions and crews",
  },
  {
    slug: "wonhee",
    stageName: "Wonhee",
    nameNative: "ì›í¬",
    birthDate: "2007-06-26",
    colorHex: "#A8EBD9",
    fact: "Scouted near Seoul Express Bus Terminal",
  },
  {
    slug: "iroha",
    stageName: "Iroha",
    nameNative: "ì´ë¡œí•˜ Â· ã„ã‚ã¯",
    birthDate: "2008-02-04",
    colorHex: "#E0C4FF",
    fact: "Started dancing very young; moved to Korea at 11 to train",
  },
];

const ALBUMS = [
  {
    slug: "super-real-me",
    title: "Super Real Me",
    albumType: "mini_album",
    releaseDate: "2024-03-25",
    lead: "Magnetic",
    themeFrom: "#FFE3EE",
    themeTo: "#FF8CC0",
  },
  {
    slug: "ill-like-you",
    title: "I'll Like You",
    albumType: "mini_album",
    releaseDate: "2024-10-21",
    lead: "Cherish (My Love)",
    themeFrom: "#FFE3EE",
    themeTo: "#B8C8FF",
  },
  {
    slug: "bomb",
    title: "bomb",
    albumType: "mini_album",
    releaseDate: "2025-06-16",
    lead: "Do the Dance",
    themeFrom: "#FFF6C2",
    themeTo: "#FFE66D",
  },
  {
    slug: "not-cute-anymore",
    title: "Not Cute Anymore",
    albumType: "single_album",
    releaseDate: "2025-11-24",
    lead: "Not Cute Anymore",
    themeFrom: "#DCE6FF",
    themeTo: "#4D7CFF",
  },
  {
    slug: "mamihlapinatapai",
    title: "Mamihlapinatapai",
    albumType: "mini_album",
    releaseDate: "2026-04-30",
    lead: "It's Me",
    themeFrom: "#DDF7F1",
    themeTo: "#8BE8D4",
  },
];

/** Centers on the 10 x 10 city grid, matching `lib/home/city-teaser.ts`. Houses are small, landmarks large. */
const CITY_SPOTS: {
  name: string;
  description: string;
  x: number;
  y: number;
  scale: number;
  color?: string;
  member?: string;
}[] = [
  {
    name: "Record Store",
    description: "Where the discography lives.",
    x: 2,
    y: 2,
    scale: 2,
    color: "#FF8CC0",
  },
  {
    name: "Arena",
    description: "Where the shows happen.",
    x: 7.2,
    y: 1.9,
    scale: 3,
    color: "#4D7CFF",
  },
  {
    name: "School",
    description: "A place to study the lore.",
    x: 2,
    y: 6.2,
    scale: 2.2,
    color: "#8BE8D4",
  },
  {
    name: "CafÃ©",
    description: "A quiet corner for fan notes.",
    x: 7.4,
    y: 7.2,
    scale: 1.7,
    color: "#FFE66D",
  },
  {
    name: "Yunah's House",
    description: "",
    x: 4.55,
    y: 4.65,
    scale: 1,
    member: "yunah",
  },
  {
    name: "Minju's House",
    description: "",
    x: 5.75,
    y: 4.65,
    scale: 1,
    member: "minju",
  },
  {
    name: "Moka's House",
    description: "",
    x: 4.55,
    y: 5.85,
    scale: 1,
    member: "moka",
  },
  {
    name: "Wonhee's House",
    description: "",
    x: 5.75,
    y: 5.85,
    scale: 1,
    member: "wonhee",
  },
  {
    name: "Iroha's House",
    description: "",
    x: 5.15,
    y: 7.05,
    scale: 1,
    member: "iroha",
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
  nav: DEFAULT_NAV,
  footer: { text: DEFAULT_FOOTER_TEXT },
  ai_prompt: AI_PROMPT,
  fandom: {
    name: "GLLIT",
    name_native: "ê¸€ë¦¿",
    color: "#FF8CC0",
    debut_date: "2024-03-25",
  },
  photo_layout: "mosaic",
};

/**
 * Fan Club starter content, all draft: the yearly GLLIT-day countdown (Mar 25 00:00 KST), a binder of
 * 5 members x 2 versions for the latest album, and placeholder room items. Skipped when the table already
 * has rows, so CMS edits are never overwritten. Photocards carry no image: the binder draws a gradient.
 */
async function seedFanClub(db: SeedDb) {
  const [haveCountdown] = await db
    .select({ id: countdowns.id })
    .from(countdowns)
    .limit(1);
  if (!haveCountdown) {
    await db.insert(countdowns).values({
      title: "GLLIT day",
      kind: "anniversary",
      targetAt: nextAnniversary("2024-03-25"),
    });
  }

  const [havePhotocard] = await db
    .select({ id: photocards.id })
    .from(photocards)
    .limit(1);
  if (!havePhotocard) {
    const [latest] = await db
      .select({ id: albums.id })
      .from(albums)
      .orderBy(desc(albums.releaseDate))
      .limit(1);
    const memberRows = await db
      .select({ id: members.id })
      .from(members)
      .orderBy(members.sortOrder);
    if (latest && memberRows.length) {
      await db.insert(photocards).values(
        memberRows.flatMap((m, i) =>
          ["A", "B"].map((version, v) => ({
            albumId: latest.id,
            memberId: m.id,
            version,
            sortOrder: i * 2 + v,
          })),
        ),
      );
    }
  }

  const [haveItem] = await db
    .select({ id: roomItems.id })
    .from(roomItems)
    .limit(1);
  if (!haveItem) {
    await db.insert(roomItems).values(
      ROOM_ITEMS.map((r) => ({
        slug: r.slug,
        name: r.name,
        unlockRule: { kind: r.kind, count: r.count },
      })),
    );
  }
}

/** Placeholder items: names and rules are for editors to change in /admin/settings. */
const ROOM_ITEMS = [
  { slug: "welcome-rug", name: "Welcome rug", kind: "login", count: 1 },
  { slug: "desk-lamp", name: "Desk lamp", kind: "login", count: 3 },
  { slug: "card-shelf", name: "Card shelf", kind: "card", count: 3 },
  {
    slug: "light-stick-stand",
    name: "Light stick stand",
    kind: "live_attend",
    count: 1,
  },
  { slug: "poster-wall", name: "Poster wall", kind: "card", count: 8 },
  { slug: "reading-nook", name: "Reading nook", kind: "login", count: 7 },
] as const;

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

  // City spots from the home page drawing: four landmarks and the five member houses. Draft until an
  // editor publishes them; a house is linked to its member, so it takes the member's color.
  const existingSpots = await db.select({ id: citySpots.id }).from(citySpots);
  if (existingSpots.length === 0) {
    const memberRows = await db
      .select({ id: members.id, slug: members.slug })
      .from(members);
    const memberId = new Map(memberRows.map((m) => [m.slug, m.id]));
    await db.insert(citySpots).values(
      CITY_SPOTS.map((s) => ({
        name: s.name,
        description: s.description,
        posX: s.x,
        posY: s.y,
        posZ: 0,
        scale: s.scale,
        colorHex: s.color ?? null,
        linkType: s.member ? "member" : null,
        linkId: s.member ? (memberId.get(s.member) ?? null) : null,
      })),
    );
  }

  await seedFanClub(db);

  await db
    .insert(tags)
    .values(BLOG_TAGS.map((t) => ({ slug: t.slug, name: t.name })))
    .onConflictDoNothing({ target: tags.slug });

  await db
    .insert(siteSettings)
    .values(Object.entries(SETTINGS).map(([key, value]) => ({ key, value })))
    .onConflictDoNothing({ target: siteSettings.key });

  return { members: newMembers.length, albums: newAlbums.length };
}
