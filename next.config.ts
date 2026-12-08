import type { NextConfig } from "next";

// Static security headers. The Content-Security-Policy is set per request in
// proxy.ts because it carries a fresh nonce.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Hellen's scenes are read from disk by their route.
  outputFileTracingIncludes: { "/api/escenas/[id]": ["./content/escenas/**"] },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Nothing may be framed, except the scenes, which only this site frames (lib/media/scenes.ts).
      { source: "/((?!api/escenas/).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
    ];
  },
};

export default nextConfig;
