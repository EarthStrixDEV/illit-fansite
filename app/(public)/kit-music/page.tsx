import { notFound } from "next/navigation";
import { MusicBoard } from "@/components/music/MusicBoard";
import { sampleAlbums } from "./sample-data";

export const metadata = { title: "Music preview", robots: { index: false } };

/** Dev-only preview of /music with sample data. Add ?empty=1 to see the page with no releases. */
export default async function KitMusicPage({
  searchParams,
}: {
  searchParams: Promise<{ empty?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { empty } = await searchParams;
  return <MusicBoard albums={empty === "1" ? [] : sampleAlbums()} />;
}
