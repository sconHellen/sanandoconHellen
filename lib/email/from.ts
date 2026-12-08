/** The sender's display name in every inbox. */
export const SENDER_NAME = "Sanando con Hellen";
const DEFAULT_ADDRESS = "hola@sanandoconhellen.com";

/**
 * The From header, always with the brand as display name: a bare address in EMAIL_FROM
 * ("hola@…") would show up in Gmail as just "hola".
 */
export function senderFrom(configured: string | undefined): string {
  const v = configured?.trim();
  if (!v) return `${SENDER_NAME} <${DEFAULT_ADDRESS}>`;
  const named = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (named) return `${named[1]!.trim() || SENDER_NAME} <${named[2]!.trim()}>`;
  return `${SENDER_NAME} <${v}>`;
}
