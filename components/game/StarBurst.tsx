"use client";

import { Star } from "@/components/ui/icons";
import { STAR_BURST_COUNT, starBurstPiece } from "@/lib/game/public-view";
import "@/styles/game.css";

/**
 * Stars fanning out from the middle of the quiz card when an answer is right (see game.css). The caller renders it
 * only when motion is allowed; with no animation the stars stay invisible.
 */
export function StarBurst() {
  return (
    <div className="game-burst" aria-hidden="true">
      {Array.from({ length: STAR_BURST_COUNT }, (_, i) => {
        const p = starBurstPiece(i);
        return (
          <Star
            key={i}
            size={p.size}
            fill={p.color}
            className="game-burst-star"
            style={
              {
                "--dx": `${p.dx}px`,
                "--dy": `${p.dy}px`,
                "--rot": `${p.rot}deg`,
                animationDelay: `${p.delay}ms`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
