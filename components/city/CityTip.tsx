"use client";

import type { Ref } from "react";
import { LinkButton } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Close } from "@/components/ui/icons";
import type { CitySpot } from "@/lib/city/types";
import "@/styles/city.css";

/**
 * The card over a building: name, description and a link button. The scene moves it (`elRef`) to sit above the building;
 * it stays hidden until the first placement so it never flashes in the corner. Hovering keeps it open; a click or tap
 * pins it (`pinned`), which is what makes the link reachable on a touch screen.
 */
export function CityTip({
  spot,
  pinned,
  elRef,
  onEnter,
  onLeave,
  onClose,
}: {
  spot: CitySpot;
  pinned: boolean;
  elRef: Ref<HTMLDivElement>;
  onEnter: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const { link } = spot;
  return (
    <div
      ref={elRef}
      role="group"
      aria-label={spot.name}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      className="absolute top-0 left-0 z-10 w-[min(260px,calc(100%-16px))] will-change-transform"
      style={{ visibility: "hidden" }}
    >
      <div className="city-tip sticker-card flex flex-col gap-2 px-4 py-3.5 text-left">
        <div className="flex items-start justify-between gap-2">
          <h3 className="m-0 font-display text-[17px] leading-tight font-extrabold">
            {spot.name}
          </h3>
          {pinned && (
            <IconButton
              label="Close"
              onClick={onClose}
              className="-mt-2 -mr-2 shrink-0"
            >
              <Close size={16} />
            </IconButton>
          )}
        </div>
        {spot.description && (
          <p className="m-0 text-sm leading-normal text-muted">
            {spot.description}
          </p>
        )}
        {link && (
          <LinkButton
            href={link.href}
            className="min-h-10 self-start px-4 text-sm"
            {...(link.external ? { target: "_blank" } : {})}
          >
            {link.label}
          </LinkButton>
        )}
      </div>
    </div>
  );
}
