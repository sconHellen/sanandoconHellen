// Current versions of the legal documents. Bump when a text changes so consent is asked again.
// Version 1: final texts of 2026-12-10 (content/legal.ts).
export const LEGAL_VERSIONS = {
  terms: "1",
  privacy: "1",
  cookies: "1",
} as const;

/**
 * Notices that are accepted before paying but are not part of the first sign-in (Hellen's
 * "Antes de pagar" of 2026-12-10). Bump when their text changes. Version 2: full texts of 2026-12-10 (content/legal.ts).
 */
export const NOTICE_VERSIONS = {
  health: "2",
  guarantee: "2",
} as const;

/** What a checkout consent records: the version of every text the person accepted. */
export function consentVersions(): Record<string, string> {
  return { terms: LEGAL_VERSIONS.terms, privacy: LEGAL_VERSIONS.privacy, health: NOTICE_VERSIONS.health, guarantee: NOTICE_VERSIONS.guarantee };
}
