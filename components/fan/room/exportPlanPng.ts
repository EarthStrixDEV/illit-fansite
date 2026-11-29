import {
  ROOM_HALF,
  itemColor,
  itemSize,
  type Placement,
  type RoomItem,
} from "@/lib/fan/room-rules";

type PlacedItem = Pick<RoomItem, "slug" | "name"> & { placement: Placement };

const SIZE = 1000;

/** Draws the 2D plan of the room to a PNG data URL, for the share button when there is no 3D canvas to save. */
export function drawPlanPng(items: readonly PlacedItem[]): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#eaf4ff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const pad = 60;
  const floor = SIZE - pad * 2;
  ctx.fillStyle = "#f3e4d6";
  ctx.fillRect(pad, pad, floor, floor);
  ctx.strokeStyle = "rgba(30, 27, 58, 0.12)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 6; i++) {
    const p = pad + (floor / 6) * i;
    ctx.beginPath();
    ctx.moveTo(p, pad);
    ctx.lineTo(p, pad + floor);
    ctx.moveTo(pad, p);
    ctx.lineTo(pad + floor, p);
    ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 24px system-ui, sans-serif";
  for (const item of items) {
    const [w, , d] = itemSize(item.slug);
    const width =
      Math.min(0.42, Math.max(0.2, (Math.max(w, d) + 0.5) / 6)) * floor;
    const height = width / 1.25;
    const cx = pad + ((item.placement.x + ROOM_HALF) / (ROOM_HALF * 2)) * floor;
    const cy = pad + ((item.placement.z + ROOM_HALF) / (ROOM_HALF * 2)) * floor;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(
      cx - width / 2 - 4,
      cy - height / 2 - 4,
      width + 8,
      height + 8,
    );
    ctx.fillStyle = itemColor(item.slug);
    ctx.fillRect(cx - width / 2, cy - height / 2, width, height);
    ctx.fillStyle = "#1e1b3a";
    ctx.fillText(item.name, cx, cy, width - 16);
  }
  return canvas.toDataURL("image/png");
}
