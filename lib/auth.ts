import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { withUser } from "./db/client";
import { profiles } from "./db/schema";
import { getNeonAuth } from "./neon-auth";
import { hasRole, type Role } from "./roles";

export type CurrentUser = {
  id: string;
  name: string | null;
  email: string | null;
  role: Role;
  isBanned: boolean;
};

/** The signed-in user's id, or null for a guest. Pass it to withUser(). */
export async function getSessionUserId(): Promise<string | null> {
  const { data } = await getNeonAuth().getSession();
  return data?.user?.id ?? null;
}

/**
 * The signed-in user with their role. The first sign-in creates the `profiles` row
 * (always as a fan; site_app has no grant to set a role). Once per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const { data } = await getNeonAuth().getSession();
  const user = data?.user;
  if (!user) return null;

  const profile = await withUser(user.id, async (db) => {
    const [existing] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, user.id));
    if (existing) return existing;
    await db
      .insert(profiles)
      .values({
        id: user.id,
        displayName: user.name ?? null,
        avatarUrl: user.image ?? null,
      })
      .onConflictDoNothing();
    const [created] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, user.id));
    return created;
  });

  return {
    id: user.id,
    name: user.name ?? profile.displayName,
    email: user.email ?? null,
    role: profile.role,
    isBanned: profile.isBanned,
  };
});

/** For pages, layouts and server actions. Signed out goes to sign-in; a fan or banned user goes home. */
export async function requireRole(
  min: Exclude<Role, "fan">,
): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in");
  if (!hasRole(user, min)) redirect("/");
  return user;
}

export type RoleCheck =
  { ok: true; user: CurrentUser } | { ok: false; response: Response };

/** For route handlers: 401 when signed out, 403 when the role is too low. */
export async function checkRole(min: Exclude<Role, "fan">): Promise<RoleCheck> {
  const user = await getCurrentUser();
  if (!user)
    return {
      ok: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    };
  if (!hasRole(user, min))
    return {
      ok: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    };
  return { ok: true, user };
}
