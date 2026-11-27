// Types and pure helpers shared by the admin Users API and screen.
export const USER_ROLES = ["admin", "editor", "fan"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: "Admin",
  editor: "Editor",
  fan: "Fan",
};

/** The most rows the list returns. */
export const USERS_LIMIT = 200;
export const SEARCH_MAX = 100;

/** A user as the admin API returns it (JSON-safe). There is no email here: emails live in Neon Auth. */
export type AdminUser = {
  id: string;
  displayName: string | null;
  role: UserRole;
  isBanned: boolean;
  /** ISO timestamp. */
  createdAt: string;
};

export type AdminUserList = {
  items: AdminUser[];
  /** True when more users match than `items` holds. */
  truncated: boolean;
  limit: number;
};

/** The first 8 characters of an id, enough to tell users apart. */
export const shortId = (id: string) => (id.length > 8 ? `${id.slice(0, 8)}…` : id);
