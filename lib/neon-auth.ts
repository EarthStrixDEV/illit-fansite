import { createNeonAuth } from "@neon/auth/next/server";
import { requireEnv } from "./env";

type NeonAuth = ReturnType<typeof createNeonAuth>;

let instance: NeonAuth | undefined;
let handlers: ReturnType<NeonAuth["handler"]> | undefined;
let middleware: ReturnType<NeonAuth["middleware"]> | undefined;

/** The Neon Auth (managed Better Auth) server client. Created on first use so `next build` needs no secrets. */
export function getNeonAuth(): NeonAuth {
  instance ??= createNeonAuth({
    baseUrl: requireEnv("NEON_AUTH_BASE_URL"),
    cookies: { secret: requireEnv("NEON_AUTH_COOKIE_SECRET") },
  });
  return instance;
}

export function authHandlers() {
  handlers ??= getNeonAuth().handler();
  return handlers;
}

/** Redirects signed-out visitors to the sign-in page. Only /admin goes through it (see proxy.ts). */
export function authMiddleware() {
  middleware ??= getNeonAuth().middleware({ loginUrl: "/auth/sign-in" });
  return middleware;
}
