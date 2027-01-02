export const AuthErrorCode = {
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
  SESSION_REVOKED: "SESSION_REVOKED",
  SESSION_IDLE_EXPIRED: "SESSION_IDLE_EXPIRED",
  SESSION_ABSOLUTE_LIMIT: "SESSION_ABSOLUTE_LIMIT",
  INVALID_TOKEN: "INVALID_TOKEN",
} as const;

export type AuthErrorCode = (typeof AuthErrorCode)[keyof typeof AuthErrorCode];

export const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
export const INACTIVITY_WARNING_DURATION_MS = 5 * 60 * 1000; // 5 minutes
export const SERVER_INACTIVITY_GRACE_MS =
  INACTIVITY_TIMEOUT_MS + INACTIVITY_WARNING_DURATION_MS; // 35 minutes
export const ABSOLUTE_SESSION_LIMIT_MS = 12 * 60 * 60 * 1000; // 12 hours
export const SLIDING_UPDATE_THRESHOLD_MS = 60 * 1000; // 1 minute

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createAuthUnauthorizedPayload(
  errorCode: AuthErrorCode,
  message: string,
): { errorCode: AuthErrorCode; message: string } {
  return { errorCode, message };
}

export function isTokenExpiredError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { name?: unknown; message?: unknown };
  return (
    candidate.name === "TokenExpiredError" ||
    (typeof candidate.message === "string" &&
      /jwt expired/i.test(candidate.message))
  );
}
