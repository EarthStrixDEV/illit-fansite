import { cx } from "@/lib/cx";
import {
  ROOM_HALF,
  itemColor,
  itemSize,
  type Placement,
  type RoomItem,
} from "@/lib/fan/room-rules";
import "@/styles/fan-room.css";

type PlacedItem = Pick<RoomItem, "id" | "slug" | "name"> & {
  placement: Placement;
};

const pct = (n: number) => `${((n + ROOM_HALF) / (ROOM_HALF * 2)) * 100}%`;

/**
 * The same room from above: a 6 x 6 grid with every placed item as a sticker at its x / z. It renders on the server, so it
 * is what shows first, on narrow screens, with reduced motion, without WebGL, and when the 3D scene fails.
 */
export function RoomPlan({
  items,
  className,
}: {
  items: readonly PlacedItem[];
  className?: string;
}) {
  return (
    <div className={cx("fan-room-plan relative aspect-square", className)}>
      {items.map((item) => {
        const [w, , d] = itemSize(item.slug);
        const width = Math.min(
          42,
          Math.max(20, ((Math.max(w, d) + 0.5) / 6) * 100),
        );
        return (
          <span
            key={item.id}
            className="fan-room-sticker"
            style={{
              left: pct(item.placement.x),
              top: pct(item.placement.z),
              width: `${width}%`,
              background: itemColor(item.slug),
            }}
          >
            {item.name}
          </span>
        );
      })}
    </div>
  );
}
