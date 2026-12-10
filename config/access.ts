/** Access rules (brief §8). Change here, nothing else. */
export const ACCESS = {
  /** Single-use sign-in links expire after this many minutes. */
  linkMinutes: 15,
  /** "No fui yo" links in the new-device notice stay valid this many days. */
  revokeLinkDays: 7,
  /** Sign-in code sent by email (owners' decision of 2026-12-10): digits, validity, wrong tries. */
  codeDigits: 6,
  codeHours: 48,
  codeMaxAttempts: 5,
  /** A signed-in device stays signed in this many days without a new link. */
  sessionDays: 30,
  /** The player reports every N seconds; a lock older than staleSeconds is free. */
  heartbeatSeconds: 30,
  staleSeconds: 90,
} as const;
