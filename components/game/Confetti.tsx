"use client";

import { useEffect, useState } from "react";
import { CONFETTI_COUNT, confettiPiece } from "@/lib/game/public-view";
import "@/styles/game.css";

const LIFETIME_MS = 4500;

/**
 * A burst of paper pieces falling over the result card, in CSS only (see game.css). The caller renders it only when
 * motion is allowed. Each piece is placed by `confettiPiece(i)`, so the burst looks the same on every render and
 * matches between server and browser. It removes itself once the last piece has fallen.
 */
export function Confetti() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDone(true), LIFETIME_MS);
    return () => clearTimeout(timer);
  }, []);
  if (done) return null;

  return (
    <div className="game-confetti" aria-hidden="true">
      {Array.from({ length: CONFETTI_COUNT }, (_, i) => {
        const p = confettiPiece(i);
        return (
          <span
            key={i}
            className="game-confetti-piece"
            style={
              {
                left: `${p.left}%`,
                "--c": p.color,
                "--s": `${p.size}px`,
                "--d": `${p.duration}s`,
                "--delay": `${p.delay}s`,
                "--x": `${p.drift}px`,
                "--r": `${p.spin}deg`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
