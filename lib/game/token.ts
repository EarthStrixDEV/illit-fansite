import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { requireEnv } from "../env";
import { MAX_ROUND_MINUTES } from "./types";

/**
 * What a round token says. `items` is the question order, so the server never has to trust the client
 * about which questions were asked; `uid` ties the round to the player who may submit it (null = a guest,
 * who can play but not save a score); `rid` makes a round submittable once (game_scores.round_id is unique).
 */
const ClaimsSchema = z.object({
  v: z.literal(1),
  rid: z.string().uuid(),
  uid: z.string().min(1).nullable(),
  season: z.string().min(1).max(16),
  items: z.array(z.string().uuid()).min(1).max(50),
  iat: z.number().int().positive(),
});
export type RoundClaims = Omit<z.infer<typeof ClaimsSchema>, "v">;

export type VerifyResult =
  | { ok: true; claims: RoundClaims }
  | { ok: false; reason: "malformed" | "signature" | "expired" };

const b64 = (buf: Buffer) => buf.toString("base64url");
const mac = (body: string, secret: string) =>
  createHmac("sha256", secret).update(body).digest();

/** `base64url(claims).base64url(hmac-sha256)`. Signed with GAME_TOKEN_SECRET unless a secret is passed. */
export function signRound(
  claims: RoundClaims,
  secret: string = requireEnv("GAME_TOKEN_SECRET"),
): string {
  const body = b64(Buffer.from(JSON.stringify({ v: 1, ...claims })));
  return `${body}.${b64(mac(body, secret))}`;
}

/** Checks the signature first, then the shape, then the age. Never throws for a bad token. */
export function verifyRound(
  token: string,
  now: number = Date.now(),
  secret: string = requireEnv("GAME_TOKEN_SECRET"),
): VerifyResult {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1])
    return { ok: false, reason: "malformed" };
  const [body, sig] = parts;

  const given = Buffer.from(sig, "base64url");
  const expected = mac(body, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return { ok: false, reason: "signature" };

  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  const parsed = ClaimsSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: "malformed" };

  const { v: _v, ...claims } = parsed.data;
  void _v;
  // A token from the future (clock skew beyond 5 s) or older than a round may last is not usable.
  const age = now - claims.iat;
  if (age < -5_000 || age > MAX_ROUND_MINUTES * 60_000)
    return { ok: false, reason: "expired" };
  return { ok: true, claims };
}
