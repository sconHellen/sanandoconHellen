import { NextResponse, type NextRequest } from "next/server";
import { r2HostFromEnv } from "@/lib/media/r2";

/**
 * Builds a strict, per-request Content-Security-Policy.
 * Scripts: only same-origin bundles carrying the request nonce ('strict-dynamic'),
 * never 'unsafe-inline'. Inline style *attributes* are allowed because
 * framework components (e.g. next/image) emit them; style *elements* need the nonce.
 */
export function buildCsp(nonce: string, isDev: boolean, mediaHost: string | null = null): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    // Audio is fetched from short-lived signed URLs on the media storage host.
    `connect-src 'self'${mediaHost ? ` https://${mediaHost}` : ""}`,
    // <audio> elements follow the protected route's redirect to the signed storage URL.
    `media-src 'self' blob:${mediaHost ? ` https://${mediaHost}` : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!isDev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const mediaHost = r2HostFromEnv();
  const csp = buildCsp(nonce, process.env.NODE_ENV === "development", mediaHost);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
