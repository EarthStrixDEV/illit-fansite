import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { BinderBoard } from "@/components/fan/binder/BinderBoard";
import { binderApi } from "@/components/fan/binder/api-client";
import { withUser } from "@/lib/db/client";
import {
  getBinderCards,
  getMyTrades,
  getTradeMatches,
  listBinderAlbums,
  pickAlbumId,
} from "@/lib/fan/binder-queries";
import type {
  BinderAlbum,
  BinderCard,
  TradePanelData,
} from "@/lib/fan/binder-logic";
import { requireFanUser } from "@/lib/fan/session";

export async function generateMetadata(): Promise<Metadata> {
  // Fan Club pages are login-gated, so search engines get nothing from them.
  return pageMetadata({
    title: "Photocard binder",
    path: "/fan/binder",
    description:
      "Track the photocards you have and want, and find fans to swap with. An unofficial fan site.",
    noindex: true,
  });
}

// Personal data (the fan's own binder and trades), so it renders per request.
export const dynamic = "force-dynamic";

type Loaded = {
  albums: BinderAlbum[];
  albumId: string | null;
  cards: BinderCard[];
  trades: TradePanelData;
};

export default async function BinderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const requested = (await searchParams).album;
  const album = typeof requested === "string" ? requested : null;
  const user = await requireFanUser(
    album ? `/fan/binder?album=${encodeURIComponent(album)}` : "/fan/binder",
  );

  let loaded: Loaded | null = null;
  try {
    loaded = await withUser(user.id, async (db) => {
      const albums = await listBinderAlbums(db);
      const albumId = pickAlbumId(albums, album);
      return {
        albums,
        albumId,
        cards: albumId ? await getBinderCards(db, user.id, albumId) : [],
        trades: {
          matches: await getTradeMatches(db, albumId, 3),
          trades: await getMyTrades(db, user.id),
        },
      };
    });
  } catch (e) {
    // No database (local dev without secrets) or Neon unreachable: the page still renders, with a notice.
    console.error(
      "binder page failed:",
      e instanceof Error ? e.message : "unknown error",
    );
  }

  return (
    <BinderBoard
      // A new album starts from its own server data.
      key={loaded?.albumId ?? "none"}
      albums={loaded?.albums ?? []}
      albumId={loaded?.albumId ?? null}
      cards={loaded?.cards ?? []}
      initialTrades={loaded?.trades ?? { matches: [], trades: [] }}
      api={binderApi}
      unavailable={loaded === null}
    />
  );
}
