import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { r2HostFromEnv } from "./r2";
import { presignUrl } from "./sigv4";

/**
 * Media storage behind one interface (brief §3 "VideoProvider"; also used for audio).
 *  - "r2":    private Cloudflare R2 bucket, short-lived presigned URLs.
 *  - "local": files on disk (development and automated tests only).
 */
export type MediaDelivery = { kind: "redirect"; url: string } | { kind: "bytes"; body: Uint8Array };

const SIGNED_URL_SECONDS = 300;

export function mediaProvider(): "r2" | "local" | null {
  const p = process.env.VIDEO_PROVIDER?.trim().toLowerCase();
  if (p === "r2") return "r2";
  if (p === "local" || (!p && !process.env.VERCEL_ENV)) return "local";
  return null; // misconfigured deployment: refuse rather than guess
}

export function r2Host(): string | null {
  return r2HostFromEnv();
}

export async function deliverMedia(key: string): Promise<MediaDelivery | null> {
  const provider = mediaProvider();
  if (provider === "r2") {
    const host = r2Host();
    // Trim: values pasted into the Vercel dashboard often carry a trailing space or newline,
    // which makes R2 reject the request (400). The upload script trims them the same way.
    const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID?.trim();
    const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY?.trim();
    const R2_BUCKET = process.env.R2_BUCKET?.trim();
    if (!host || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
      const missing = [
        !host && "R2_ACCOUNT_ID (o R2_JURISDICTION con valor raro)",
        !R2_ACCESS_KEY_ID && "R2_ACCESS_KEY_ID",
        !R2_SECRET_ACCESS_KEY && "R2_SECRET_ACCESS_KEY",
        !R2_BUCKET && "R2_BUCKET",
      ].filter(Boolean);
      console.error(`[media] R2 not configured; missing: ${missing.join(", ")}`);
      return null;
    }
    const url = presignUrl({
      method: "GET",
      host,
      path: `/${R2_BUCKET}/${key}`,
      region: "auto",
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
      expiresSeconds: SIGNED_URL_SECONDS,
    });
    return { kind: "redirect", url };
  }
  if (provider === "local") {
    // Dev/test only: the turbopackIgnore hint keeps this dynamic path out of output tracing,
    // so local audio files are never bundled into the deployed functions.
    const root = resolve(/* turbopackIgnore: true */ process.cwd(), process.env.MEDIA_LOCAL_DIR ?? "media-out");
    const path = resolve(join(root, key));
    if (!path.startsWith(root)) return null;
    try {
      return { kind: "bytes", body: new Uint8Array(await readFile(path)) };
    } catch {
      return null;
    }
  }
  console.error(`[media] VIDEO_PROVIDER is "${process.env.VIDEO_PROVIDER ?? ""}" (expected "r2" on Vercel)`);
  return null;
}

function r2Config() {
  const host = r2Host();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET?.trim();
  return host && accessKeyId && secretAccessKey && bucket ? { host, accessKeyId, secretAccessKey, bucket } : null;
}

/**
 * Where the admin's browser uploads a file: a 15-minute presigned PUT to R2 (needs a CORS rule
 * on the bucket, docs/MEDIA.md), or a local admin-only route in development and tests.
 */
export function uploadTarget(key: string): string | null {
  const provider = mediaProvider();
  if (provider === "r2") {
    const c = r2Config();
    if (!c) return null;
    return presignUrl({ method: "PUT", host: c.host, path: `/${c.bucket}/${key}`, region: "auto", accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, expiresSeconds: 900 });
  }
  if (provider === "local") return `/api/admin/subida-local?key=${encodeURIComponent(key)}`;
  return null;
}

/** Whether a stored object exists (checked before a delivery is confirmed). */
export async function mediaExists(key: string): Promise<boolean> {
  const provider = mediaProvider();
  if (provider === "r2") {
    const c = r2Config();
    if (!c) return false;
    const url = presignUrl({ method: "HEAD", host: c.host, path: `/${c.bucket}/${key}`, region: "auto", accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, expiresSeconds: 60 });
    const res = await fetch(url, { method: "HEAD" });
    return res.ok;
  }
  if (provider === "local") {
    const path = localPath(key);
    if (!path) return false;
    try {
      await readFile(path);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/** Absolute path of a key in the local media folder (dev/tests), or null if it escapes it. */
export function localPath(key: string): string | null {
  const root = resolve(/* turbopackIgnore: true */ process.cwd(), process.env.MEDIA_LOCAL_DIR ?? "media-out");
  const path = resolve(join(root, key));
  return path.startsWith(root + "/") ? path : null;
}

/** Deletes a stored object (right to erasure). Missing objects count as deleted. */
export async function deleteMedia(key: string): Promise<boolean> {
  const provider = mediaProvider();
  if (provider === "r2") {
    const c = r2Config();
    if (!c) return false;
    const url = presignUrl({ method: "DELETE", host: c.host, path: `/${c.bucket}/${key}`, region: "auto", accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, expiresSeconds: 60 });
    const res = await fetch(url, { method: "DELETE" });
    return res.ok || res.status === 404;
  }
  if (provider === "local") {
    const path = localPath(key);
    if (!path) return false;
    await rm(path, { force: true });
    return true;
  }
  return false;
}

/**
 * Reads a stored object on the server (the personalised-meditation package the admin uploaded,
 * a personal scene). Null when it is missing or storage is not configured.
 */
export async function readMedia(key: string): Promise<Buffer | null> {
  const provider = mediaProvider();
  if (provider === "r2") {
    const c = r2Config();
    if (!c) return null;
    const url = presignUrl({ method: "GET", host: c.host, path: `/${c.bucket}/${key}`, region: "auto", accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, expiresSeconds: 120 });
    const res = await fetch(url);
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  if (provider === "local") {
    const path = localPath(key);
    if (!path) return null;
    try {
      return await readFile(path);
    } catch {
      return null;
    }
  }
  return null;
}

/** Stores an object from the server. */
export async function putMedia(key: string, body: Buffer, contentType: string): Promise<boolean> {
  const provider = mediaProvider();
  if (provider === "r2") {
    const c = r2Config();
    if (!c) return false;
    const url = presignUrl({ method: "PUT", host: c.host, path: `/${c.bucket}/${key}`, region: "auto", accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, expiresSeconds: 300 });
    const res = await fetch(url, { method: "PUT", body: new Uint8Array(body), headers: { "Content-Type": contentType } });
    return res.ok;
  }
  if (provider === "local") {
    const path = localPath(key);
    if (!path) return false;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, new Uint8Array(body));
    return true;
  }
  return false;
}
