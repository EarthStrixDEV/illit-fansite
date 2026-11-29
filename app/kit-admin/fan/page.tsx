import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/admin/PageHeader";
import {
  FanSection,
  type FanPreviewData,
} from "@/components/admin/settings/FanSection";
import type {
  AdminCountdown,
  AdminMessage,
  AdminPhotocard,
  AdminRoomItem,
  AdminRoomRef,
  AlbumOption,
  MediaOption,
  MemberOption,
} from "@/lib/fan/admin-view";

export const metadata = {
  title: "Admin fan club preview (dev only)",
  robots: { index: false },
};

/** A flat colored square as an image, so the preview needs no files and shows no real picture. */
const placeholder = (color: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${color}"/></svg>`,
  )}`;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const image = (n: number, color: string): MediaOption => ({
  id: uuid(100 + n),
  name: `sample-${n}.webp`,
  url: placeholder(color),
  alt: "Sample alt text",
  credit: "Sample credit",
  license: "own",
});
const IMAGES = [image(1, "#c9d3e6"), image(2, "#e6c9d3"), image(3, "#d3e6c9")];

const MODEL: MediaOption = {
  id: uuid(200),
  name: "sample-model.glb",
  url: "",
  alt: null,
  credit: "Sample credit",
  license: "own",
};

const ALBUMS: AlbumOption[] = [
  {
    id: uuid(1),
    title: "Sample Album Two",
    status: "published",
    releaseDate: "2025-06-01",
  },
  {
    id: uuid(2),
    title: "Sample Album One",
    status: "published",
    releaseDate: "2024-03-25",
  },
  {
    id: uuid(3),
    title: "Sample Album Three",
    status: "draft",
    releaseDate: null,
  },
];

const MEMBERS: MemberOption[] = [
  {
    id: uuid(11),
    stageName: "Member One",
    colorHex: "#f7b6d2",
    status: "published",
  },
  {
    id: uuid(12),
    stageName: "Member Two",
    colorHex: "#b6d4f7",
    status: "published",
  },
  {
    id: uuid(13),
    stageName: "Member Three",
    colorHex: "#d6f7b6",
    status: "published",
  },
  {
    id: uuid(14),
    stageName: "Member Four",
    colorHex: "#f7e6b6",
    status: "published",
  },
  {
    id: uuid(15),
    stageName: "Member Five",
    colorHex: "#d6b6f7",
    status: "published",
  },
];

/** Sample content with times relative to now, so every state shows. All text is placeholder text. */
function sample(now: number): FanPreviewData {
  const at = (ms: number) => new Date(now + ms).toISOString();

  const countdowns: AdminCountdown[] = [
    {
      id: uuid(21),
      title: "Sample anniversary",
      kind: "anniversary",
      targetAt: at(40 * DAY),
      albumId: null,
      teasers: [
        {
          label: "Sample teaser one",
          unlockAt: at(30 * DAY),
          mediaId: IMAGES[0].id,
        },
        {
          label: "Sample teaser two",
          unlockAt: at(38 * DAY),
          mediaId: IMAGES[1].id,
        },
      ],
      status: "published",
      room: {
        id: uuid(31),
        countdownId: uuid(21),
        opensAt: at(40 * DAY - HOUR),
        closesAt: at(40 * DAY + HOUR),
        slowModeSec: 5,
        cheers: 1280,
      },
    },
    {
      id: uuid(22),
      title: "Sample comeback",
      kind: "comeback",
      targetAt: at(90 * DAY),
      albumId: ALBUMS[2].id,
      teasers: [],
      status: "draft",
      room: null,
    },
    {
      id: uuid(23),
      title: "Sample release, last month",
      kind: "release",
      targetAt: at(-30 * DAY),
      albumId: ALBUMS[1].id,
      teasers: [],
      status: "published",
      room: null,
    },
  ];

  const photocards: AdminPhotocard[] = MEMBERS.flatMap((m, i) =>
    (["A", "B"] as const).map((version, v): AdminPhotocard => {
      const img = i === 0 && v === 0 ? IMAGES[0] : null;
      return {
        id: uuid(300 + i * 2 + v),
        albumId: ALBUMS[0].id,
        memberId: m.id,
        version,
        imageId: img?.id ?? null,
        image: img,
        sortOrder: i * 2 + v,
        status: i < 3 ? "published" : "draft",
      };
    }),
  );

  const items: AdminRoomItem[] = [
    {
      id: uuid(41),
      slug: "welcome-rug",
      name: "Welcome rug",
      ruleKind: "login",
      ruleCount: 1,
      modelId: null,
      model: null,
      status: "published",
    },
    {
      id: uuid(42),
      slug: "card-shelf",
      name: "Card shelf",
      ruleKind: "card",
      ruleCount: 3,
      modelId: MODEL.id,
      model: MODEL,
      status: "published",
    },
    {
      id: uuid(43),
      slug: "light-stick-stand",
      name: "Light stick stand",
      ruleKind: "live_attend",
      ruleCount: 1,
      modelId: null,
      model: null,
      status: "draft",
    },
  ];

  const rooms: AdminRoomRef[] = countdowns.flatMap((c) =>
    c.room
      ? [
          {
            id: c.room.id,
            countdownId: c.id,
            countdownTitle: c.title,
            opensAt: c.room.opensAt,
            closesAt: c.room.closesAt,
            cheers: c.room.cheers,
          },
        ]
      : [],
  );

  const messages: AdminMessage[] = [
    ["Sample fan A", "Sample message one", false],
    ["Sample fan B", "Sample message two, hidden by an editor", true],
    ["Sample fan C", "Sample message three", false],
  ].map(([name, body, hidden], i) => ({
    id: 3 - i,
    roomId: uuid(31),
    userId: `sample-user-${i}`,
    displayName: name as string,
    body: body as string,
    isHidden: hidden as boolean,
    createdAt: at(-(i + 1) * 60_000),
  }));

  return {
    countdowns: {
      items: countdowns,
      options: { albums: ALBUMS, images: IMAGES },
    },
    photocards: {
      items: photocards,
      options: { albums: ALBUMS, members: MEMBERS, images: IMAGES },
    },
    items: { items, options: { models: [MODEL] } },
    rooms,
    messages: { items: messages, more: false },
  };
}

/** Built once when the server loads the page: the samples are days away from every edge, so they stay in their state. */
const SAMPLES = sample(Date.now());

/**
 * Dev-only preview of the Fan Club section with a fake admin and sample content in every state. Saving and
 * hiding call /api/admin/fan/** and fail here without a session. 404 in production.
 */
export default function KitAdminFanPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <PageHeader
        title="Settings"
        description="Preview of the Fan Club section."
      />
      <FanSection initial={SAMPLES} />
    </AdminShell>
  );
}
