// Plain, JSON-safe data for the Fan Club hub (/fan). No Date objects: the cached read stores JSON.

/** A licensed image with the credit that must be shown next to it. */
export type HubImage = {
  url: string;
  alt: string;
  credit: string;
};

export type HubMember = {
  id: string;
  name: string;
  nameNative: string | null;
  /** Always a valid `#rrggbb`. */
  color: string;
  photo: HubImage | null;
};

/** One published release. Its colors dress the page when a fan picks the era. */
export type HubEra = {
  id: string;
  title: string;
  /** "Mini album · Mar 25, 2024". */
  sub: string;
  /** Always valid `#rrggbb`. */
  from: string;
  to: string;
};

export type HubTeaser = {
  label: string;
  /** ISO instant, or null when no unlock time is set (the slot stays locked). */
  unlockAt: string | null;
  /** Only present once `unlockAt` has passed and the image is licensed and public. */
  image: HubImage | null;
};

export type HubCountdown = {
  /** The `countdowns` row, or null for the computed anniversary fallback. */
  id: string | null;
  title: string;
  kind: "comeback" | "anniversary" | "release" | "fallback";
  /** ISO instant. */
  targetAt: string;
  teasers: HubTeaser[];
  /** A live room exists for this countdown, so "Join the waiting room" has somewhere to go. */
  hasRoom: boolean;
};

/** Published data every visitor sees. */
export type HubContent = {
  members: HubMember[];
  eras: HubEra[];
  /** The next published countdown that has not passed yet, or null. */
  countdown: HubCountdown | null;
};

export type ThemeMode = "bias" | "era";

/** A fan's look: her bias color or an album era. Ids may be null (nothing picked yet). */
export type HubTheme = {
  mode: ThemeMode;
  biasId: string | null;
  eraId: string | null;
};

/** What the page knows about the visitor. */
export type HubViewer =
  | { kind: "guest" }
  /** Signed in, no `fan_profiles` row yet: the hub asks for a nickname. */
  | { kind: "new" }
  | { kind: "member"; nickname: string; day: number }
  /** Signed in, but the profile could not be read: never ask for a nickname (it could overwrite the real one). */
  | { kind: "error" };

export type FanProfileRow = {
  nickname: string;
  theme: HubTheme;
  /** `YYYY-MM-DD`. */
  joinedAt: string;
};

export type ProfileErrorCode =
  | "login_required"
  | "bad_request"
  | "nickname_required"
  | "unknown_member"
  | "unknown_album"
  | "unavailable";
