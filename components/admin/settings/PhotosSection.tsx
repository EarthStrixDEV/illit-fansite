"use client";

import {
  PHOTO_LAYOUT_LABEL,
  PHOTO_LAYOUTS,
  type PhotoLayout,
} from "@/lib/photos/types";
import { SectionFrame } from "./SectionFrame";
import { SettingForm } from "./SettingForm";
import { plainAdapter, useSettingForm } from "./use-settings";

const LAYOUT = plainAdapter<"photo_layout">();

/** A rough picture of each layout: the shape of its tiles, not a preview of real photos. */
const PICTURE: Record<PhotoLayout, string[]> = {
  // x y w h of each tile in a 60x40 box
  mosaic: [
    "0 0 28 24",
    "30 0 30 12",
    "30 14 14 10",
    "46 14 14 10",
    "0 26 18 14",
    "20 26 40 14",
  ],
  masonry: [
    "0 0 18 26",
    "20 0 18 14",
    "40 0 20 20",
    "0 28 18 12",
    "20 16 18 24",
    "40 22 20 18",
  ],
  grid: [
    "0 0 18 18",
    "21 0 18 18",
    "42 0 18 18",
    "0 22 18 18",
    "21 22 18 18",
    "42 22 18 18",
  ],
  collage: [
    "2 4 26 20",
    "22 12 24 20",
    "38 2 20 18",
    "8 24 20 14",
    "40 22 18 16",
  ],
  endless: ["0 0 60 8", "0 11 60 8", "0 22 60 8", "20 34 20 4"],
};

function LayoutPicture({ layout }: { layout: PhotoLayout }) {
  return (
    <svg
      viewBox="0 0 60 40"
      className="adm-set-layout-pic"
      aria-hidden="true"
      focusable="false"
    >
      {PICTURE[layout].map((t, i) => {
        const [x, y, w, h] = t.split(" ").map(Number);
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={w}
            height={h}
            rx={2.5}
            fill="currentColor"
            opacity={0.55}
            transform={
              layout === "collage"
                ? `rotate(${[-4, 3, -2, 5, -3][i]} ${x + w / 2} ${y + h / 2})`
                : undefined
            }
          />
        );
      })}
    </svg>
  );
}

/** The layout /photo opens in. Visitors can still switch it there. */
export function PhotosSection() {
  const form = useSettingForm("photo_layout", LAYOUT);

  return (
    <SectionFrame
      id="photos"
      title="Photos"
      description="The layout /photo opens in. Visitors can still switch layouts on that page."
    >
      <SettingForm forms={[form]} savedMessage="Photo layout saved">
        <fieldset className="adm-set-fieldset">
          <legend className="adm-label">Default layout</legend>
          <div className="adm-set-layouts">
            {PHOTO_LAYOUTS.map((layout) => (
              <label key={layout} className="adm-set-layout">
                <LayoutPicture layout={layout} />
                <span className="adm-set-layout-name">
                  <input
                    type="radio"
                    name="photo-layout"
                    value={layout}
                    checked={form.draft === layout}
                    onChange={() => form.setDraft(layout)}
                  />
                  {PHOTO_LAYOUT_LABEL[layout]}
                </span>
              </label>
            ))}
          </div>
          {form.errors[""] && (
            <span role="alert" className="adm-m-error">
              {form.errors[""]}
            </span>
          )}
        </fieldset>
      </SettingForm>
    </SectionFrame>
  );
}
