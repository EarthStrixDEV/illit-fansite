import { notFound } from "next/navigation";
import { PreviewBoard } from "./PreviewBoard";
import { SAMPLE_ALBUMS, type PreviewOptions } from "./sample-data";

export const metadata = {
  title: "Photocard binder preview",
  robots: { index: false },
};

/**
 * Dev-only preview of /fan/binder with ten generic sample cards and an in-memory API instead of /api/fan.
 * `?empty=1` has no cards, `?failsave=1` makes the first save fail (the slot rolls back, the retry works),
 * `?notrades=1` starts without matches or trades, `?album=<id>` picks a set chip.
 */
export default async function KitFanBinderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const album =
    SAMPLE_ALBUMS.find((a) => a.id === params.album)?.id ?? SAMPLE_ALBUMS[0].id;
  const options: PreviewOptions = {
    empty: params.empty === "1",
    failSave: params.failsave === "1",
    noTrades: params.notrades === "1",
    album,
  };
  return <PreviewBoard key={`${album}-${options.empty}`} options={options} />;
}
