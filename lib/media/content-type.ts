/** Media type from a storage key's extension (audio-only: the .mp4 files carry AAC audio). */
export function mediaContentType(key: string): string {
  if (key.endsWith(".mp4") || key.endsWith(".m4a")) return "audio/mp4";
  if (key.endsWith(".wav")) return "audio/wav";
  return "audio/mpeg";
}
