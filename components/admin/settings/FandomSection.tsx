"use client";

import { useId } from "react";
import { SETTING_DEFAULTS, type SettingValue } from "@/lib/settings/schema";
import { SectionFrame } from "./SectionFrame";
import { SettingForm } from "./SettingForm";
import { useSettingForm, type SettingAdapter } from "./use-settings";

type FandomDraft = {
  name: string;
  nameNative: string;
  color: string;
  debutDate: string;
};

const FANDOM: SettingAdapter<"fandom", FandomDraft> = {
  toDraft: (f: SettingValue<"fandom">) => ({
    name: f.name,
    nameNative: f.name_native ?? "",
    color: f.color,
    debutDate: f.debut_date,
  }),
  // An empty native name is left out of the saved value rather than saved as "".
  toValue: (d) => ({
    name: d.name,
    ...(d.nameNative.trim() ? { name_native: d.nameNative } : {}),
    color: d.color,
    debut_date: d.debutDate,
  }),
};

const isHex = (c: string) => /^#[0-9a-fA-F]{6}$/.test(c);

/** Fandom name, its color and the debut date. */
export function FandomSection() {
  const uid = useId();
  const form = useSettingForm("fandom", FANDOM);
  const { draft, errors } = form;
  const patch = (change: Partial<FandomDraft>) =>
    form.setDraft((d) => ({ ...d, ...change }));
  const id = (n: string) => `${uid}-${n}`;
  const err = (field: string, input: string) =>
    errors[field] ? (
      <span id={id(`${input}-err`)} className="adm-m-error">
        {errors[field]}
      </span>
    ) : null;
  const describe = (field: string, input: string, hint?: string) =>
    [hint, errors[field] ? id(`${input}-err`) : undefined]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <SectionFrame
      id="fandom"
      title="Fandom"
      description="The fandom’s name, its color and the group’s debut date."
    >
      <SettingForm forms={[form]} savedMessage="Fandom saved">
        <div className="adm-grid-2">
          <div className="adm-field">
            <label className="adm-label" htmlFor={id("name")}>
              Fandom name <span aria-hidden="true">*</span>
            </label>
            <input
              id={id("name")}
              className="adm-input"
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
              aria-invalid={!!errors.name}
              aria-describedby={describe("name", "name")}
              autoComplete="off"
            />
            {err("name", "name")}
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor={id("native")}>
              Name in Korean
            </label>
            <input
              id={id("native")}
              className="adm-input"
              lang="ko"
              value={draft.nameNative}
              onChange={(e) => patch({ nameNative: e.target.value })}
              aria-invalid={!!errors.name_native}
              aria-describedby={describe(
                "name_native",
                "native",
                id("native-hint"),
              )}
              autoComplete="off"
            />
            <span id={id("native-hint")} className="adm-hint">
              Optional.
            </span>
            {err("name_native", "native")}
          </div>
        </div>

        <div className="adm-grid-2">
          <div className="adm-field">
            <label className="adm-label" htmlFor={id("color-hex")}>
              Fandom color <span aria-hidden="true">*</span>
            </label>
            <div className="adm-m-color">
              <input
                type="color"
                aria-label="Pick the fandom color"
                value={
                  isHex(draft.color)
                    ? draft.color.toLowerCase()
                    : SETTING_DEFAULTS.fandom.color.toLowerCase()
                }
                onChange={(e) => patch({ color: e.target.value })}
              />
              <input
                id={id("color-hex")}
                className="adm-input adm-mono"
                style={{ width: "9rem" }}
                value={draft.color}
                onChange={(e) => patch({ color: e.target.value })}
                aria-invalid={!!errors.color}
                aria-describedby={describe("color", "color", id("color-hint"))}
                autoComplete="off"
                spellCheck={false}
                maxLength={7}
              />
            </div>
            <span id={id("color-hint")} className="adm-hint">
              Fan-picked until an official color is confirmed.
            </span>
            {err("color", "color")}
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor={id("debut")}>
              Debut date <span aria-hidden="true">*</span>
            </label>
            <input
              id={id("debut")}
              type="date"
              className="adm-input"
              value={draft.debutDate}
              onChange={(e) => patch({ debutDate: e.target.value })}
              aria-invalid={!!errors.debut_date}
              aria-describedby={describe("debut_date", "debut")}
            />
            {err("debut_date", "debut")}
          </div>
        </div>
      </SettingForm>
    </SectionFrame>
  );
}
