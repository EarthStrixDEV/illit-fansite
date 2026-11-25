import type { NextRequest } from "next/server";
import { authMiddleware } from "@/lib/neon-auth";

// Signed-out visitors to /admin go to the sign-in page. Roles are checked in the admin layout and in each route handler.
export default function proxy(request: NextRequest) {
  return authMiddleware()(request);
}

export const config = { matcher: ["/admin/:path*"] };
