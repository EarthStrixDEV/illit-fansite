import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { MembersAdmin } from "@/components/admin/members/MembersAdmin";
import { completeness, type AdminMember } from "@/lib/members/admin-view";

export const metadata = {
  title: "Admin members preview (dev only)",
  robots: { index: false },
};

// Inline SVGs stand in for Blob images so the preview needs no network.
const art = (a: string, b: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
  )}`;

const SRC = "https://beliftlab.com/artist/profile/Illit";

function member(
  n: number,
  m: Omit<
    AdminMember,
    | "id"
    | "sortOrder"
    | "updatedAt"
    | "completeness"
    | "avatarUrl"
    | "coverUrl"
    | "coverId"
  > & { avatarUrl?: string | null },
): AdminMember {
  const base = {
    ...m,
    id: `10000000-0000-4000-8000-00000000000${n}`,
    sortOrder: n,
    updatedAt: "2026-11-01T00:00:00.000Z",
    avatarUrl: m.avatarUrl ?? null,
    coverId: null,
    coverUrl: null,
  };
  return { ...base, completeness: completeness(base) };
}

const MEMBERS: AdminMember[] = [
  member(0, {
    slug: "yunah",
    stageName: "Yunah",
    nameNative: "윤아",
    realName: "Song Yun-ah",
    birthDate: "2004-01-15",
    nationality: "South Korean",
    position: [],
    colorHex: "#FFB3D1",
    bio: "Sang in the Chungju MBC Children’s Choir.",
    avatarId: "00000000-0000-4000-8000-0000000000a1",
    avatarUrl: art("#ffb3d1", "#b8c8ff"),
    status: "published",
    facts: [
      { id: "f1", label: "Height", value: "165 cm", sourceUrl: SRC },
      { id: "f2", label: "MBTI", value: "INFP", sourceUrl: SRC },
    ],
  }),
  member(1, {
    slug: "minju",
    stageName: "Minju",
    nameNative: "민주",
    realName: null,
    birthDate: "2004-05-11",
    nationality: "South Korean",
    position: ["Vocal"],
    colorHex: "#B8C8FF",
    bio: null,
    avatarId: null,
    status: "draft",
    facts: [
      { id: "f3", label: "Height", value: "164 cm", sourceUrl: SRC },
      { id: "f4", label: "Hobby", value: "Drawing", sourceUrl: null },
    ],
  }),
  member(2, {
    slug: "moka",
    stageName: "Moka",
    nameNative: "모카 · もか",
    realName: null,
    birthDate: "2004-10-08",
    nationality: "Japanese",
    position: [],
    colorHex: "#FFD9A8",
    bio: null,
    avatarId: null,
    status: "draft",
    facts: [],
  }),
  member(3, {
    slug: "wonhee",
    stageName: "Wonhee",
    nameNative: "원희",
    realName: null,
    birthDate: "2007-06-26",
    nationality: "South Korean",
    position: [],
    colorHex: "#A8EBD9",
    bio: null,
    avatarId: null,
    status: "archived",
    facts: [],
  }),
  member(4, {
    slug: "iroha",
    stageName: "Iroha",
    nameNative: "이로하 · いろは",
    realName: null,
    birthDate: null,
    nationality: null,
    position: [],
    colorHex: "#E0C4FF",
    bio: null,
    avatarId: null,
    status: "draft",
    facts: [],
  }),
];

/** Dev-only preview of the Members screen with sample data and a fake user. 404 in production. */
export default function KitAdminMembersPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <MembersAdmin initial={MEMBERS} />
    </AdminShell>
  );
}
