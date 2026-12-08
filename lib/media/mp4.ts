/** Duration of an MP4/M4A file in seconds, from its movie header (mvhd); null when not found. */
export function mp4Duration(buf: Uint8Array): number | null {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const type = (p: number) => String.fromCharCode(buf[p + 4]!, buf[p + 5]!, buf[p + 6]!, buf[p + 7]!);
  const find = (from: number, to: number, want: string): [number, number] | null => {
    let p = from;
    while (p + 8 <= to) {
      let size = v.getUint32(p);
      let head = 8;
      if (size === 1) {
        if (p + 16 > to) return null;
        size = Number(v.getBigUint64(p + 8));
        head = 16;
      } else if (size === 0) size = to - p;
      if (size < head) return null;
      if (type(p) === want) return [p + head, Math.min(p + size, to)];
      p += size;
    }
    return null;
  };
  const moov = find(0, buf.length, "moov");
  if (!moov) return null;
  const mvhd = find(moov[0], moov[1], "mvhd");
  if (!mvhd) return null;
  const p = mvhd[0];
  const version = buf[p];
  const scale = version === 1 ? v.getUint32(p + 20) : v.getUint32(p + 12);
  const units = version === 1 ? Number(v.getBigUint64(p + 24)) : v.getUint32(p + 16);
  return scale ? units / scale : null;
}
