"use client";

import { useId } from "react";
import { checkFooter } from "./footer-check";
import { SectionFrame } from "./SectionFrame";
import { SettingForm } from "./SettingForm";
import { plainAdapter, useSettingForm } from "./use-settings";

const NAME = plainAdapter<"site_name">();
const FOOTER = {
  toDraft: (v: { text: string }) => v.text,
  toValue: (text: string) => ({ text }),
};

const Tick = ({ ok }: { ok: boolean }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={ok ? "M5 12l5 5 9-10" : "M6 6l12 12M18 6L6 18"} />
  </svg>
);

/** Site name and the footer disclaimer. */
export function GeneralSection() {
  const uid = useId();
  const name = useSettingForm("site_name", NAME);
  const footer = useSettingForm("footer", FOOTER);
  const checks = checkFooter(footer.draft);
  const nameError = name.errors[""];
  const footerError = footer.errors.text;

  return (
    <SectionFrame
      id="general"
      title="General"
      description="Site name and the disclaimer shown in every footer."
    >
      <SettingForm forms={[name, footer]} savedMessage="General settings saved">
        <div className="adm-field">
          <label className="adm-label" htmlFor={`${uid}-name`}>
            Site name
          </label>
          <input
            id={`${uid}-name`}
            className="adm-input"
            value={name.draft}
            onChange={(e) => name.setDraft(e.target.value)}
            aria-invalid={!!nameError}
            aria-describedby={nameError ? `${uid}-name-err` : undefined}
            autoComplete="off"
          />
          {nameError && (
            <span id={`${uid}-name-err`} className="adm-m-error">
              {nameError}
            </span>
          )}
        </div>

        <div className="adm-field">
          <label className="adm-label" htmlFor={`${uid}-footer`}>
            Disclaimer <span aria-hidden="true">*</span>
          </label>
          <textarea
            id={`${uid}-footer`}
            className="adm-input"
            rows={3}
            value={footer.draft}
            onChange={(e) => footer.setDraft(e.target.value)}
            aria-invalid={!!footerError}
            aria-describedby={`${uid}-footer-hint${footerError ? ` ${uid}-footer-err` : ""}`}
          />
          <ul id={`${uid}-footer-hint`} className="adm-set-checks">
            {checks.map((c) => (
              <li key={c.label} data-ok={c.ok}>
                <Tick ok={c.ok} />
                <span>
                  {c.label}
                  <span className="sr-only">
                    {c.ok ? " (done)" : " (missing)"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {footerError && (
            <span id={`${uid}-footer-err`} className="adm-m-error">
              {footerError}
            </span>
          )}
        </div>

        <div className="adm-row adm-set-info">
          <span>
            <span className="adm-label">Event times</span>
            <br />
            <span className="adm-hint">Shown in KST and Thai time.</span>
          </span>
          <span className="adm-badge adm-badge-neutral">Automatic</span>
        </div>
      </SettingForm>
    </SectionFrame>
  );
}
