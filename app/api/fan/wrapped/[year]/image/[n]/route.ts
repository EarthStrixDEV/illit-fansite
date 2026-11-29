import { fanErrorResponse } from "@/lib/fan/errors";
import { getFanUser } from "@/lib/fan/session";
import { buildSlides, currentWrappedYear, parseYear } from "@/lib/fan/wrapped";
import { getWrappedSnapshot } from "@/lib/fan/wrapped-read";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BLOB_HOST = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/;

/** The PNG the cron stored, or null when there is none / it cannot be fetched (the caller renders instead). */
async function storedPng(url: string | undefined): Promise<Uint8Array | null> {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || !BLOB_HOST.test(u.hostname)) return null;
    const res = await fetch(u);
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch (e) {
    console.error(
      "wrapped image: stored copy unreadable, rendering instead",
      e,
    );
    return null;
  }
}

/**
 * GET /api/fan/wrapped/<year>/image/<n>[?download=1]: slide n (0-based) of the signed-in fan's own Wrapped as a
 * 1080x1920 PNG. Serves the copy the cron stored in Blob; renders it on the spot when there is none. Always the
 * caller's own snapshot (the user id comes from the session, never from the URL).
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ year: string; n: string }> },
) {
  const { year: rawYear, n: rawN } = await ctx.params;
  const year = parseYear(rawYear, currentWrappedYear());
  if (year === null || !/^\d{1,2}$/.test(rawN))
    return Response.json({ error: "Not found" }, { status: 404 });

  const user = await getFanUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });

  try {
    const data = await getWrappedSnapshot(user.id, year);
    const slides = data ? buildSlides(data) : [];
    const i = Number(rawN);
    if (!data || i >= slides.length)
      return Response.json({ error: "Not found" }, { status: 404 });

    let png = await storedPng(data.images[i]);
    if (!png) {
      const { renderSlidePng } = await import("@/lib/fan/wrapped-image");
      png = await renderSlidePng(
        slides[i],
        i,
        slides.length,
        data.nickname,
        data.fandomName,
      );
    }

    const download = new URL(req.url).searchParams.get("download") === "1";
    return new Response(Buffer.from(png), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="wrapped-${year}-${i + 1}.png"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    const mapped = fanErrorResponse(e);
    if (mapped) return mapped;
    console.error("wrapped image failed", e);
    return Response.json(
      { error: "Could not load the image" },
      { status: 500 },
    );
  }
}
