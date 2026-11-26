import { withUser } from "@/lib/db/client";
import { handlePhotosGet } from "@/lib/photos/public-api";

/** Public: the next pages of photos for the endless layout. See lib/photos/public-api.ts. */
export function GET(request: Request) {
  return handlePhotosGet(request, (fn) => withUser(null, fn));
}
