import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import { Star } from "@/components/ui/icons";
import type { CitySpot } from "@/lib/city/types";
import { CityPlaces } from "./CityPlaces";
import { CityStage } from "./CityStage";

/**
 * The whole /city page body. Data comes through props, so the dev preview renders it with sample spots.
 * With nothing published it shows a short note in place of the map.
 */
export function CityView({
  spots,
  fandomName,
}: {
  spots: readonly CitySpot[];
  fandomName: string;
}) {
  return (
    <>
      <section className="dot-grid relative overflow-hidden px-6 pt-12 pb-10 sm:pt-14">
        <Star
          size={110}
          fill="#8BE8D4"
          className="absolute top-10 right-[6%] max-md:hidden motion-safe:animate-[spin_14s_linear_infinite]"
        />
        <div className="relative mx-auto flex max-w-[900px] flex-col items-center gap-5 text-center">
          <nav aria-label="Breadcrumb" className="text-sm text-muted">
            <ol className="flex items-center gap-2">
              <li>
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center rounded-lg px-1 hover:text-ink"
                >
                  Home
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="font-bold text-ink">
                City
              </li>
            </ol>
          </nav>
          <h1 className="font-display text-[clamp(44px,9vw,104px)] leading-[0.95] font-black tracking-[-0.04em] text-balance [overflow-wrap:anywhere]">
            {fandomName}{" "}
            <span className="inline-block -rotate-2 rounded-2xl bg-pop px-3.5 text-[#1e1b3a]">
              Town
            </span>
          </h1>
          <p className="max-w-[56ch] text-[17px] leading-relaxed text-muted">
            A 3D mini city. The record store, the arena, the school, the café
            and five member houses. Every building is a door.
          </p>
        </div>
      </section>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-6 pt-4 pb-[72px]">
        {spots.length === 0 ? (
          <EmptyState>
            The city is still being built. No buildings are open yet, so check
            back soon.
          </EmptyState>
        ) : (
          <>
            <div className="overflow-hidden rounded-[28px] shadow-sticker">
              <CityStage spots={spots} />
            </div>
            <CityPlaces spots={spots} />
          </>
        )}
      </div>
    </>
  );
}
