"use client";

import type { SettingValue } from "@/lib/settings/schema";
import { LinkListEditor, rowId, type LinkRow } from "./LinkListEditor";
import { SectionFrame } from "./SectionFrame";
import { SettingForm } from "./SettingForm";
import { useSettingForm, type SettingAdapter } from "./use-settings";

const SOCIAL: SettingAdapter<"social_links", LinkRow[]> = {
  toDraft: (links: SettingValue<"social_links">) =>
    links.map((l) => ({ id: rowId(), label: l.label, target: l.url })),
  toValue: (rows) => rows.map((r) => ({ label: r.label, url: r.target })),
};

/** Links to official and fan accounts, listed in the footer in this order. */
export function SocialSection() {
  const social = useSettingForm("social_links", SOCIAL);

  return (
    <SectionFrame
      id="social"
      title="Social links"
      description="Official and fan accounts, in the order shown. Each one is an http(s) address."
    >
      <SettingForm forms={[social]} savedMessage="Social links saved">
        <LinkListEditor
          noun="social link"
          rows={social.draft}
          onChange={social.setDraft}
          targetField="url"
          targetLabel="Address"
          targetPlaceholder="https://…"
          errors={social.errors}
          maxRows={12}
          empty="No social links yet."
        />
      </SettingForm>
    </SectionFrame>
  );
}
