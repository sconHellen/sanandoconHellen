/**
 * Minimal ZIP reader (stored and deflate entries), enough to look inside the packages Hellen's
 * team exports without a new dependency. Reads the central directory, so it works on zips made
 * by Windows, macOS and most tools. ZIP64 and encrypted entries are reported as unsupported.
 */
import { inflateRawSync } from "node:zlib";

export interface ZipEntry {
  /** Path inside the zip, with forward slashes. */
  name: string;
  size: number;
  /** Uncompressed bytes (decompressed on demand). */
  read(): Buffer;
}

const EOCD = 0x06054b50;
const CEN = 0x02014b50;
const LOC = 0x04034b50;

export function listZip(buf: Buffer): ZipEntry[] {
  // The end-of-central-directory record is in the last 22 + 65535 bytes.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("no es un .zip válido");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || p === 0xffffffff) throw new Error("zip demasiado grande (ZIP64), descomprímelo primero");

  const out: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== CEN) throw new Error("directorio del zip dañado");
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    // Bit 11: UTF-8 names; older Windows zips use CP437, close enough to latin1 for our names.
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString(flags & 0x800 ? "utf8" : "latin1").replace(/\\/g, "/");
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue;

    out.push({
      name,
      size,
      read() {
        if (flags & 1) throw new Error(`${name}: está cifrado`);
        if (buf.readUInt32LE(local) !== LOC) throw new Error(`${name}: entrada dañada`);
        const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
        const data = buf.subarray(start, start + csize);
        if (method === 0) return Buffer.from(data);
        if (method === 8) return inflateRawSync(data);
        throw new Error(`${name}: compresión no soportada (${method})`);
      },
    });
  }
  return out;
}
