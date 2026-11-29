"use client";

import Link from "next/link";
import { useId } from "react";
import { AI_TOPIC_LABEL, AI_TOPICS, type AiTopic } from "@/lib/settings/schema";
import { SectionFrame } from "./SectionFrame";
import { SettingForm } from "./SettingForm";
import { plainAdapter, useSettingForm } from "./use-settings";

const ENABLED = plainAdapter<"ai_enabled">();
const PROMPT = plainAdapter<"ai_prompt">();
const TOPICS = plainAdapter<"ai_topics">();

/** Locked: the generator enforces these, so the admin shows them but cannot change them. */
const GUARDRAILS = [
  "Every post is labeled “AI-written” on the live site.",
  "No quotes attributed to members, ever.",
  "Facts must match CMS data or a cited official source; anything else is flagged.",
  "A person must approve each post before it goes live.",
];

/** The AI daily post: on or off, what it is told to write, and which topics it may pick from. */
export function AiSection() {
  const uid = useId();
  const enabled = useSettingForm("ai_enabled", ENABLED);
  const prompt = useSettingForm("ai_prompt", PROMPT);
  const topics = useSettingForm("ai_topics", TOPICS);
  const promptError = prompt.errors[""];
  const topicsError = topics.errors[""];

  const toggleTopic = (topic: AiTopic, on: boolean) =>
    topics.setDraft((list) =>
      on
        ? AI_TOPICS.filter((t) => t === topic || list.includes(t))
        : list.filter((t) => t !== topic),
    );

  return (
    <SectionFrame
      id="ai"
      title="AI daily post"
      description={
        <>
          Writes one draft a day. Drafts wait in{" "}
          <Link href="/admin/blog" className="underline">
            AI Blog
          </Link>{" "}
          for a person to approve.
        </>
      }
    >
      <SettingForm
        forms={[enabled, prompt, topics]}
        savedMessage="AI daily post settings saved"
      >
        <div className="adm-row">
          <span>
            <span id={`${uid}-on`} className="adm-label">
              Generate a daily draft
            </span>
            <br />
            <span className="adm-hint">
              Off by default. Turning it on only starts drafts; nothing is
              published without approval.
            </span>
          </span>
          <button
            type="button"
            role="switch"
            className="adm-switch"
            aria-checked={enabled.draft}
            aria-labelledby={`${uid}-on`}
            onClick={() => enabled.setDraft(!enabled.draft)}
          >
            <span className="adm-switch-track">
              <span className="adm-switch-knob" />
            </span>
          </button>
        </div>

        <div className="adm-row adm-set-info">
          <span>
            <span className="adm-label">Schedule</span>
            <br />
            <span className="adm-hint">
              Runs once a day at 09:00 Thai time. The run time, timezone and
              model are set in the deployment, not here.
            </span>
          </span>
          <span className="adm-badge adm-badge-neutral">Fixed</span>
        </div>

        <div className="adm-field">
          <label className="adm-label" htmlFor={`${uid}-prompt`}>
            Prompt
          </label>
          <textarea
            id={`${uid}-prompt`}
            className="adm-input"
            rows={6}
            value={prompt.draft}
            onChange={(e) => prompt.setDraft(e.target.value)}
            aria-invalid={!!promptError}
            aria-describedby={`${uid}-prompt-hint${promptError ? ` ${uid}-prompt-err` : ""}`}
          />
          <span id={`${uid}-prompt-hint`} className="adm-hint">
            What the writer is told each day. The guardrails below apply on top
            of it.
          </span>
          {promptError && (
            <span id={`${uid}-prompt-err`} className="adm-m-error">
              {promptError}
            </span>
          )}
        </div>

        <fieldset className="adm-set-fieldset">
          <legend className="adm-label">Topics it can pick from</legend>
          {AI_TOPICS.map((topic) => (
            <label key={topic} className="adm-check">
              <input
                type="checkbox"
                checked={topics.draft.includes(topic)}
                onChange={(e) => toggleTopic(topic, e.target.checked)}
              />
              {AI_TOPIC_LABEL[topic]}
            </label>
          ))}
          {topicsError && (
            <span role="alert" className="adm-m-error">
              {topicsError}
            </span>
          )}
        </fieldset>

        <div className="adm-set-locked" role="group" aria-label="Guardrails">
          <div className="adm-row" style={{ minHeight: 0 }}>
            <span className="adm-label">Guardrails</span>
            <span className="adm-badge adm-badge-neutral">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
              Locked
            </span>
          </div>
          <ul className="adm-set-locked-list">
            {GUARDRAILS.map((line) => (
              <li key={line}>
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
                  <path d="M5 12l5 5 9-10" />
                </svg>
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <span className="adm-hint">
            These can’t be switched off from the admin.
          </span>
        </div>
      </SettingForm>
    </SectionFrame>
  );
}
