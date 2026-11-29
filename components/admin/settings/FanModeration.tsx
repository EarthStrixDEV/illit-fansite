"use client";

import { useEffect, useId, useState } from "react";
import {
  fetchMessages,
  fetchRooms,
  setMessageHidden,
} from "@/lib/fan/admin-client";
import { formatInZone, BANGKOK, KST } from "@/lib/time";
import {
  roomPhase,
  whenLabel,
  type AdminMessage,
  type AdminMessageList,
  type AdminRoomRef,
} from "@/lib/fan/admin-view";
import { Field, Loading, messageOf, useList } from "./FanUi";

const PHASE_TEXT = { soon: "opens soon", open: "open now", closed: "closed" };

/** "Sat, Jul 25, 18:00 KST · 16:00 ICT" for a message time (to the minute). */
const sentAt = (iso: string) =>
  `${formatInZone(iso, KST, "datetime")} KST · ${formatInZone(iso, BANGKOK, "time")} ICT`;

/**
 * Live chat moderation: pick a room, read its newest messages and hide or show them. A hidden message disappears
 * from fans' chat on their next refresh; editors still see it here, marked.
 */
export function FanModeration({
  initialRooms,
  initialMessages,
}: {
  initialRooms?: AdminRoomRef[];
  /** Preview only: shown for the first room instead of loading it. */
  initialMessages?: AdminMessageList;
}) {
  const list = useList(
    fetchRooms,
    initialRooms ? { items: initialRooms } : undefined,
  );
  const rooms = list.data?.items ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const uid = useId();
  const roomId = picked ?? rooms?.[0]?.id ?? "";
  const room = rooms?.find((r) => r.id === roomId);

  return (
    <div className="flex flex-col gap-4">
      <p className="adm-hint">
        Hide a message that breaks the rules. Fans stop seeing it on their next
        refresh; you can show it again. Rooms are made on the Countdowns tab.
      </p>

      {rooms === null ? (
        <Loading error={list.error} onRetry={list.reload} what="live rooms" />
      ) : rooms.length === 0 ? (
        <p className="adm-pg-empty">
          No live rooms yet. Add one to a countdown on the Countdowns tab.
        </p>
      ) : (
        <>
          <Field
            id={`${uid}-room`}
            label="Live room"
            hint={
              room
                ? `${whenLabel(room.opensAt)} → ${whenLabel(room.closesAt)} · ${PHASE_TEXT[roomPhase(room)]} · ${room.cheers.toLocaleString("en-US")} cheers`
                : undefined
            }
          >
            <select
              id={`${uid}-room`}
              className="adm-input"
              value={roomId}
              onChange={(e) => setPicked(e.target.value)}
              aria-describedby={`${uid}-room-hint`}
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.countdownTitle}
                </option>
              ))}
            </select>
          </Field>
          <RoomMessages
            key={roomId}
            roomId={roomId}
            initial={roomId === rooms[0].id ? initialMessages : undefined}
          />
        </>
      )}
    </div>
  );
}

/** The messages of one room (remounted when the room changes). */
function RoomMessages({
  roomId,
  initial,
}: {
  roomId: string;
  initial?: AdminMessageList;
}) {
  const [messages, setMessages] = useState<AdminMessage[] | null>(
    initial?.items ?? null,
  );
  const [more, setMore] = useState(initial?.more ?? false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [skipLoad, setSkipLoad] = useState(initial !== undefined);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paging, setPaging] = useState(false);

  useEffect(() => {
    if (skipLoad) return;
    let live = true;
    fetchMessages(roomId)
      .then((r) => {
        if (!live) return;
        setMessages(r.items);
        setMore(r.more);
        setLoadError(null);
      })
      .catch((e: unknown) => {
        if (live) setLoadError(messageOf(e));
      });
    return () => {
      live = false;
    };
  }, [roomId, reloadKey, skipLoad]);

  function refresh() {
    setSkipLoad(false);
    setMessages(null);
    setReloadKey((k) => k + 1);
  }

  async function older() {
    const last = messages?.at(-1);
    if (!last) return;
    setPaging(true);
    setError(null);
    try {
      const r = await fetchMessages(roomId, last.id);
      setMessages((m) => [...(m ?? []), ...r.items]);
      setMore(r.more);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setPaging(false);
    }
  }

  async function toggle(m: AdminMessage) {
    setBusyId(m.id);
    setError(null);
    try {
      const next = await setMessageHidden(m.id, !m.isHidden);
      setMessages((list) =>
        (list ?? []).map((x) => (x.id === m.id ? next : x)),
      );
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="adm-pg-bar">
        <button
          type="button"
          className="adm-btn"
          onClick={refresh}
          disabled={messages === null && !loadError}
        >
          Refresh
        </button>
      </div>
      {error && (
        <p role="alert" className="adm-m-error">
          {error}
        </p>
      )}

      {messages === null ? (
        <Loading error={loadError} onRetry={refresh} what="messages" />
      ) : messages.length === 0 ? (
        <p className="adm-pg-empty">No messages in this room yet.</p>
      ) : (
        <ul className="adm-fan-msgs">
          {messages.map((m) => (
            <li
              key={m.id}
              className="adm-fan-msg"
              data-hidden={m.isHidden ? "true" : undefined}
            >
              <div className="adm-fan-msg-text">
                <span className="adm-fan-msg-meta">
                  <strong>{m.displayName}</strong>
                  <span className="adm-hint">{sentAt(m.createdAt)}</span>
                  {m.isHidden && (
                    <span className="adm-badge adm-badge-warn">Hidden</span>
                  )}
                </span>
                <span className="adm-fan-msg-body">{m.body}</span>
              </div>
              <button
                type="button"
                className="adm-btn"
                onClick={() => toggle(m)}
                disabled={busyId !== null}
                aria-busy={busyId === m.id}
                aria-label={`${m.isHidden ? "Show" : "Hide"} the message from ${m.displayName}: ${m.body}`}
              >
                {m.isHidden ? "Show" : "Hide"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {more && (
        <div>
          <button
            type="button"
            className="adm-btn"
            onClick={older}
            disabled={paging}
            aria-busy={paging}
          >
            {paging ? "Loading…" : "Load older messages"}
          </button>
        </div>
      )}
    </div>
  );
}
