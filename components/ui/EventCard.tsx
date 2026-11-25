import { cx } from "@/lib/cx";
import { Chip, type ChipTone } from "./Chip";

export type EventStatus = "upcoming" | "past" | "soldout" | "cancelled";

const STATUS: Record<
  EventStatus,
  { label: string; tone: ChipTone; block: string }
> = {
  upcoming: { label: "Upcoming", tone: "pop", block: "var(--pop)" },
  past: { label: "Past", tone: "past", block: "#B8C8FF" },
  soldout: { label: "Sold out", tone: "soldout", block: "var(--pop)" },
  cancelled: { label: "Cancelled", tone: "soldout", block: "#B8C8FF" },
};

type Props = {
  title: string;
  /** For example "Seoul · KINTEX Hall 5". */
  place: string;
  startsAt: string | Date;
  status: EventStatus;
  /** The date block shows the day in this zone. KST by default. */
  timeZone?: string;
};

export function EventCard({
  title,
  place,
  startsAt,
  status,
  timeZone = "Asia/Seoul",
}: Props) {
  const date = new Date(startsAt);
  const parts = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone,
  }).formatToParts(date);
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const s = STATUS[status];
  const dim = status === "past" || status === "cancelled";

  return (
    <article
      className={cx(
        "sticker-card flex overflow-hidden rounded-[18px]",
        dim && "opacity-90",
      )}
    >
      <time
        dateTime={date.toISOString()}
        className="flex w-[90px] flex-none flex-col items-center justify-center py-2.5 text-[#1e1b3a]"
        style={{ background: s.block }}
      >
        <span className="text-[11px] font-bold uppercase">{month}</span>
        <span className="font-display text-[28px] leading-none font-black">
          {day}
        </span>
      </time>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 px-4 py-3">
        <h3
          className={cx(
            "font-display font-extrabold",
            status === "cancelled" && "line-through",
          )}
        >
          {title}
        </h3>
        <p className="text-[13px] text-muted">{place}</p>
      </div>
      <div className="flex items-center pr-3.5">
        <Chip tone={s.tone}>{s.label}</Chip>
      </div>
    </article>
  );
}
