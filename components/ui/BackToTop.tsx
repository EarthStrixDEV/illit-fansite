"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { ArrowUp } from "./icons";
import { IconButton } from "./IconButton";

/** Pink sticker button that appears after the first screen of scrolling. */
export function BackToTop() {
  const [visible, setVisible] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;
  return (
    <IconButton
      label="Back to top"
      onClick={() =>
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" })
      }
      className="fixed right-6 bottom-6 z-40 !h-14 !w-14 !border-[3px] !border-white !bg-pop !text-[#1e1b3a] shadow-[4px_4px_0_#1e1b3a]"
    >
      <ArrowUp />
    </IconButton>
  );
}
