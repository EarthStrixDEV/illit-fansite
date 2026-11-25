const NETWORK_ERROR =
  "Couldn't reach the server. Check your connection and try again.";
const GENERIC_ERROR = "Something went wrong. Please try again.";
const INVALID_CREDENTIALS =
  "That email and password don't match. Check them and try again.";
const ALREADY_EXISTS =
  "An account with this email already exists. Try signing in instead.";

/** Better Auth error codes we word ourselves. */
const BY_CODE: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: INVALID_CREDENTIALS,
  INVALID_EMAIL: "Enter a valid email address.",
  USER_ALREADY_EXISTS: ALREADY_EXISTS,
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: ALREADY_EXISTS,
  PASSWORD_TOO_SHORT: "That password is too short. Use at least 8 characters.",
  PASSWORD_TOO_LONG: "That password is too long. Use at most 128 characters.",
  EMAIL_NOT_VERIFIED: "Verify your email address first, then sign in.",
  PROVIDER_NOT_FOUND: "Google sign-in isn't available right now.",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * A friendly, fixed message for whatever a Neon Auth call produced: the `{ error }` it returned or the
 * error it threw. Neon's client throws for any non-OK response, with the raw Better Auth body in `.error`
 * (`code`, and `status` as the HTTP status). A throw with neither is a network failure. Server text is
 * never echoed into the page.
 */
export function authErrorMessage(error: unknown): string {
  const raw = isRecord(error) && isRecord(error.error) ? error.error : error;
  const code =
    isRecord(raw) && typeof raw.code === "string" ? raw.code : undefined;
  const status =
    isRecord(raw) && typeof raw.status === "number" ? raw.status : undefined;

  if (code && BY_CODE[code]) return BY_CODE[code];
  if (status === undefined && code === undefined) return NETWORK_ERROR;
  if (status === 401) return INVALID_CREDENTIALS;
  if (status === 429) return "Too many attempts. Wait a minute and try again.";
  return GENERIC_ERROR;
}
