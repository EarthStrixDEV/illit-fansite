import { createAuthClient } from "@neon/auth/next";

/** Browser Better Auth client. It talks to our same-origin proxy at /api/auth. Import it from client components only. */
export const authClient = createAuthClient();
