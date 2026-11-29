/** Access rules (brief §8). Change here, nothing else. */
export const ACCESS = {
  /** Single-use sign-in links expire after this many minutes. */
  linkMinutes: 15,
  /** "No fui yo" links in the new-device notice stay valid this many days. */
  revokeLinkDays: 7,
  /** A signed-in device stays signed in this many days without a new link. */
  sessionDays: 30,
  /** Device changes allowed per rolling 30 days; more go to manual review. */
  deviceChangesPer30Days: 3,
  /** The player reports every N seconds; a lock older than staleSeconds is free. */
  heartbeatSeconds: 30,
  staleSeconds: 90,
} as const;
