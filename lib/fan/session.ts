import { redirect } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "../auth";

/**
 * The signed-in, non-banned fan, or null for a guest, a banned account, or a server with no auth config
 * (local dev without Neon Auth). Fan pages that work for guests call this and branch on null.
 */
export async function getFanUser(): Promise<CurrentUser | null> {
  try {
    const user = await getCurrentUser();
    return user && !user.isBanned ? user : null;
  } catch {
    return null;
  }
}

/** Where the sign-in page sends a visitor back to. Only same-site paths: it is checked again by the page. */
export function signInHref(returnTo: string): string {
  const safe = returnTo.startsWith("/") && !returnTo.startsWith("//");
  return `/auth/sign-in?redirectTo=${encodeURIComponent(safe ? returnTo : "/fan")}`;
}

/** For login-required fan pages: a guest goes to sign-in and comes back, a banned account goes home. */
export async function requireFanUser(returnTo: string): Promise<CurrentUser> {
  let user: CurrentUser | null = null;
  try {
    user = await getCurrentUser();
  } catch {
    user = null;
  }
  if (!user) redirect(signInHref(returnTo));
  if (user.isBanned) redirect("/");
  return user;
}
