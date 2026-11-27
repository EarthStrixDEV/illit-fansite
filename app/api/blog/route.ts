import { withUser } from "@/lib/db/client";
import { handleBlogGet } from "@/lib/blog/public-api";

/** Public: search, tag filter and the next pages of posts for /blog. See lib/blog/public-api.ts. */
export function GET(request: Request) {
  return handleBlogGet(request, (fn) => withUser(null, fn));
}
