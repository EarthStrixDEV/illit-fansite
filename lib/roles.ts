export type Role = "admin" | "editor" | "fan";

const RANK: Record<Role, number> = { fan: 0, editor: 1, admin: 2 };

/** True when the user has at least `min` and is not banned. A banned admin has no access. */
export function hasRole(
  user: { role: Role; isBanned: boolean },
  min: Role,
): boolean {
  return !user.isBanned && RANK[user.role] >= RANK[min];
}
