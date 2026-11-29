"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import type { HubMember } from "@/lib/fan/hub-types";
import "@/styles/fan-hub.css";

/** Pick a name, and she steps into the spotlight. Her licensed photo, or a gradient of her color. */
export function MemberStage({
  members,
  stage,
  onPick,
}: {
  members: HubMember[];
  stage: HubMember;
  onPick: (id: string) => void;
}) {
  return (
    <section className="hub-stage" aria-labelledby="hub-stage">
      <div className="hub-stage-head">
        <span className="hub-lbl hub-lbl-soft">Member stage</span>
        <h2 id="hub-stage" className="hub-h2">
          Tap a name to bring her into the spotlight
        </h2>
      </div>
      <div className="hub-stage-area">
        <span
          className="hub-cone"
          style={{
            background: `linear-gradient(180deg, ${stage.color}cc, rgba(255,255,255,0))`,
          }}
          aria-hidden="true"
        />
        <div className="hub-stage-body">
          <div
            className="hub-stage-photo"
            style={{
              background: `linear-gradient(165deg, ${stage.color}, #f6f8ff 130%)`,
            }}
          >
            {stage.photo ? (
              <>
                <Image
                  src={stage.photo.url}
                  alt={stage.photo.alt}
                  fill
                  sizes="180px"
                  className="hub-stage-img"
                />
                <span className="hub-credit">Photo: {stage.photo.credit}</span>
              </>
            ) : (
              <span>Photo coming soon</span>
            )}
          </div>
          <span className="hub-stage-name">
            {stage.name}{" "}
            {stage.nameNative && (
              <span className="hub-stage-native">{stage.nameNative}</span>
            )}
          </span>
        </div>
      </div>
      <div className="hub-stage-pills">
        {members.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={stage.id === m.id}
            className="hub-stage-pill"
            style={{ "--pill-c": m.color } as CSSProperties}
            onClick={() => onPick(m.id)}
          >
            {m.name}
          </button>
        ))}
      </div>
    </section>
  );
}
