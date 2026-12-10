// Current versions of the legal documents. Bump when a text changes so consent is asked again.
// [PENDIENTE: textos legales definitivos]
export const LEGAL_VERSIONS = {
  terms: "0-draft",
  privacy: "0-draft",
  cookies: "0-draft",
} as const;

/**
 * Notices that are accepted before paying but are not part of the first sign-in (Hellen's
 * "Antes de pagar" of 2026-12-10). Bump when their text changes. [PENDIENTE: textos definitivos]
 */
export const NOTICE_VERSIONS = {
  health: "0-draft",
  guarantee: "0-draft",
} as const;

/** What a checkout consent records: the version of every text the person accepted. */
export function consentVersions(): Record<string, string> {
  return { terms: LEGAL_VERSIONS.terms, privacy: LEGAL_VERSIONS.privacy, health: NOTICE_VERSIONS.health, guarantee: NOTICE_VERSIONS.guarantee };
}
