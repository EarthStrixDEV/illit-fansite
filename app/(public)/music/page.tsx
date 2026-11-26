import type { Metadata } from "next";
import { MusicBoard } from "@/components/music/MusicBoard";
import { getMusic } from "@/lib/music/public-queries";

export async function generateMetadata(): Promise<Metadata> {
  const albums = await getMusic();
  const count =
    albums.length > 0
      ? `${albums.length} ${albums.length === 1 ? "release" : "releases"}: `
      : "";
  return {
    title: "Music | ILLIT Fan Site (unofficial)",
    description: `${count}ILLIT's discography, tracks, music videos and era timeline. Playback goes through official Spotify and YouTube embeds. An unofficial fan site.`,
  };
}

export default async function MusicPage() {
  const albums = await getMusic();
  return <MusicBoard albums={albums} />;
}
