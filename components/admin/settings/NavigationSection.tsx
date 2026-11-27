"use client";

import { SETTING_DEFAULTS, type SettingValue } from "@/lib/settings/schema";
import { LinkListEditor, rowId, type LinkRow } from "./LinkListEditor";
import { SectionFrame } from "./SectionFrame";
import { SettingForm } from "./SettingForm";
import { useSettingForm, type SettingAdapter } from "./use-settings";

const NAV: SettingAdapter<"nav", LinkRow[]> = {
  toDraft: (nav: SettingValue<"nav">) =>
    nav.map((n) => ({ id: rowId(), label: n.label, target: n.href })),
  toValue: (rows) => rows.map((r) => ({ label: r.label, href: r.target })),
};

/** The links in the site header, in order. */
export function NavigationSection() {
  const nav = useSettingForm("nav", NAV);
  const isDefault =
    JSON.stringify(NAV.toValue(nav.draft)) ===
    JSON.stringify(SETTING_DEFAULTS.nav);

  return (
    <SectionFrame
      id="navigation"
      title="Navigation"
      description="The links in the site header, in the order shown. A link goes to a page on this site, like /music, or to an http(s) address."
    >
      <SettingForm forms={[nav]} savedMessage="Navigation saved">
        <LinkListEditor
          noun="navigation link"
          rows={nav.draft}
          onChange={nav.setDraft}
          targetField="href"
          targetLabel="Link target"
          targetPlaceholder="/music or https://…"
          errors={nav.errors}
          minRows={1}
          maxRows={12}
          actions={
            <button
              type="button"
              className="adm-btn"
              disabled={isDefault}
              onClick={nav.reset}
            >
              Reset to default
            </button>
          }
        />
      </SettingForm>
    </SectionFrame>
  );
}
