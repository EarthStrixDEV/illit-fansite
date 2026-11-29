import { EmptyState } from "@/components/ui/EmptyState";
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
  if (spots.length === 0)
    return (
      <div className="mx-auto flex max-w-[900px] flex-col gap-6 px-6 pt-14 pb-[72px]">
        <h1 className="font-display text-[clamp(44px,9vw,104px)] leading-[0.95] font-black tracking-[-0.04em] text-balance [overflow-wrap:anywhere]">
          {fandomName}{" "}
          <span className="inline-block -rotate-2 rounded-2xl bg-pop px-3.5 text-[#1e1b3a]">
            Town
          </span>
        </h1>
        <EmptyState>
          The city is still being built. No buildings are open yet, so check
          back soon.
        </EmptyState>
      </div>
    );

  return (
    <>
      <CityStage spots={spots}>
        <div className="city-panel -rotate-[1.5deg] px-4 py-2">
          <h1 className="m-0 font-display text-[22px] leading-tight font-black [overflow-wrap:anywhere]">
            {fandomName} Town
          </h1>
          <span className="text-xs text-[#5e5a78]">ILLIT mini city</span>
        </div>
      </CityStage>
      <div className="mx-auto max-w-[1200px] px-6 pt-12 pb-[72px]">
        <CityPlaces spots={spots} />
      </div>
    </>
  );
}
