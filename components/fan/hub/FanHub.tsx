"use client";

import Link from "next/link";
import {
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import type {
  HubCountdown,
  HubEra,
  HubMember,
  HubTheme,
  HubViewer,
} from "@/lib/fan/hub-types";
import { parseStoredTheme, resolveTheme } from "@/lib/fan/hub-view";
import "@/styles/fan-hub.css";
import { CountdownHero } from "./CountdownHero";
import { EraShelf } from "./EraShelf";
import {
  readGuestTheme,
  subscribeGuestTheme,
  writeGuestTheme,
} from "./guest-theme";
import { MemberStage } from "./MemberStage";
import { saveProfileViaApi, type SaveProfile } from "./profile-api";
import { ThemePicker } from "./ThemePicker";
import { Welcome } from "./Welcome";

export type FanHubProps = {
  fandomName: string;
  viewer: HubViewer;
  members: HubMember[];
  eras: HubEra[];
  countdown: HubCountdown | null;
  /** "Thu, Mar 25, 00:00 KST, which is ... in Thailand (ICT)." Built on the server so both sides print the same. */
  when: string | null;
  /** The saved look of a signed-in fan, or the default. */
  initialTheme: HubTheme;
  /** The server's clock when the page rendered. */
  serverNow: number;
  wrappedYear: number;
  /** The preview swaps in a fake that does not call the server. */
  saveProfile?: SaveProfile;
};

const FEATURES = (name: string, year: number) => [
  {
    kind: "Schedule",
    title: "AI notice reader",
    text: "Korean notice image into Thai-time events",
    href: "/fan/schedule-reader",
  },
  {
    kind: "Collect",
    title: "Photocard binder",
    text: "Have, want, and trade matches",
    href: "/fan/binder",
  },
  {
    kind: "Yearly",
    title: `${name} Wrapped ${year}`,
    text: "Your year as a fan, ready to share",
    href: `/fan/wrapped/${year}`,
  },
  {
    kind: "Space",
    title: "My room",
    text: "Decorate with what you’ve earned",
    href: "/fan/room",
  },
  {
    kind: "Letters",
    title: "Time capsule",
    text: "Opens on the next anniversary",
    href: "/fan/capsule",
  },
];

/**
 * The Fan Club hub. A signed-in fan's bias and era are saved to their profile; a guest's are kept in the browser.
 * Until a first-time fan has a nickname, their picks stay in the browser too and are sent along with it.
 */
export function FanHub({ saveProfile = saveProfileViaApi, ...p }: FanHubProps) {
  const [viewer, setViewer] = useState(p.viewer);
  const [override, setOverride] = useState<HubTheme | null>(null);
  const [stageId, setStageId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // Saves run one after another, so a quick second pick cannot be overwritten by a slower first one.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const guestRaw = useSyncExternalStore(
    subscribeGuestTheme,
    readGuestTheme,
    () => null,
  );

  const state =
    override ??
    (viewer.kind === "member"
      ? p.initialTheme
      : (parseStoredTheme(guestRaw, p.members, p.eras) ?? p.initialTheme));
  const theme = resolveTheme(state, p.members, p.eras);
  const stage =
    p.members.find((m) => m.id === (stageId ?? state.biasId)) ??
    p.members[0] ??
    null;

  const choose = (next: HubTheme) => {
    setOverride(next);
    setNote(null);
    if (viewer.kind === "member") {
      queue.current = queue.current.then(async () => {
        const r = await saveProfile({
          themeMode: next.mode,
          biasMemberId: next.biasId,
          eraAlbumId: next.eraId,
        });
        if (!r.ok) setNote(`Not saved: ${r.error}`);
      });
    } else {
      writeGuestTheme(next);
    }
  };

  const saveNickname = async (nickname: string): Promise<string | null> => {
    const r = await saveProfile({
      nickname,
      themeMode: state.mode,
      biasMemberId: state.biasId,
      eraAlbumId: state.eraId,
    });
    if (!r.ok) return r.error;
    // Keep what the fan picked while the nickname was missing; from now on the profile is the source.
    setOverride(state);
    setViewer({ kind: "member", nickname: r.nickname, day: r.day });
    return null;
  };

  const vars = {
    "--hub-tint": theme.tint,
    "--hub-from": theme.heroFrom,
    "--hub-to": theme.heroTo,
    "--hub-accent": theme.accent,
  } as CSSProperties;

  return (
    <div className="hub" style={vars}>
      <div className="hub-col">
        <Welcome
          viewer={viewer}
          fandomName={p.fandomName}
          themeLabel={theme.label}
          onSaveNickname={saveNickname}
        />

        <ThemePicker
          members={p.members}
          eras={p.eras}
          theme={theme}
          note={note}
          onPickBias={(id) => {
            setStageId(id);
            choose({ mode: "bias", biasId: id, eraId: state.eraId });
          }}
          onPickEra={(id) =>
            choose({ mode: "era", biasId: state.biasId, eraId: id })
          }
          onUseEra={() => choose({ ...state, mode: "era" })}
        />

        <CountdownHero
          countdown={p.countdown}
          serverNow={p.serverNow}
          when={p.when}
        />

        {stage && (
          <MemberStage members={p.members} stage={stage} onPick={setStageId} />
        )}

        <EraShelf
          eras={p.eras}
          theme={theme}
          onPick={(id) =>
            choose({ mode: "era", biasId: state.biasId, eraId: id })
          }
        />

        <section
          className="hub-features"
          aria-label={`More for ${p.fandomName}`}
        >
          {FEATURES(p.fandomName, p.wrappedYear).map((f) => (
            <Link key={f.href} href={f.href} className="hub-card hub-feature">
              <span className="hub-lbl">{f.kind}</span>
              <span className="hub-feature-title">{f.title}</span>
              <span className="hub-muted">{f.text}</span>
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
