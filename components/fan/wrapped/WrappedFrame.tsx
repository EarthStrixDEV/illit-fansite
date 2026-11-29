import Link from "next/link";
import type { ReactNode } from "react";
import { LinkButton } from "@/components/ui/Button";
import "@/styles/fan-wrapped.css";

/** Page chrome shared by /fan/wrapped/[year] and its dev preview: back link, title, the honest note about the data. */
export function WrappedFrame({
  year,
  fandomName,
  children,
}: {
  year: number;
  fandomName: string;
  children: ReactNode;
}) {
  return (
    <div className="wr-root">
      <div className="wr-col">
        <div className="wr-head">
          <Link href="/fan" className="wr-back">
            ← {fandomName} hub
          </Link>
          <span className="wr-lbl wr-eyebrow">Yearly · every December</span>
          <h1 className="wr-h1">
            {fandomName} Wrapped {year}
          </h1>
          <p className="wr-lede">
            Built from your activity on this site: the days you signed in, live
            rooms you joined and photocards in your binder. Stream minutes are
            not tracked here, so they are not part of it.
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}

/** A friendly message instead of the story (not built yet, nothing logged, or a load error). */
export function WrappedEmpty({
  title,
  children,
  fandomName,
}: {
  title: string;
  children: ReactNode;
  fandomName: string;
}) {
  return (
    <div className="sticker-card wr-empty">
      <h2 className="wr-empty-title">{title}</h2>
      <p className="wr-lede">{children}</p>
      <LinkButton variant="secondary" href="/fan">
        Back to the {fandomName} hub
      </LinkButton>
    </div>
  );
}
