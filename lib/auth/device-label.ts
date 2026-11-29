/**
 * Human-readable device name from the User-Agent ("Safari en iPhone"). Only used to show the
 * person which device is signed in; no fingerprinting (GDPR, brief §8.3).
 */
export function deviceLabel(ua: string | null | undefined): string {
  const s = ua ?? "";
  const browser = /Edg\//.test(s)
    ? "Edge"
    : /OPR\/|Opera/.test(s)
      ? "Opera"
      : /SamsungBrowser/.test(s)
        ? "Samsung Internet"
        : /Firefox\//.test(s)
          ? "Firefox"
          : /Chrome\/|CriOS\//.test(s)
            ? "Chrome"
            : /Safari\//.test(s)
              ? "Safari"
              : "Navegador";
  const os = /iPhone/.test(s)
    ? "iPhone"
    : /iPad/.test(s)
      ? "iPad"
      : /Android/.test(s)
        ? /Mobile/.test(s)
          ? "Android"
          : "tablet Android"
        : /SMART-TV|SmartTV|Tizen|Web0S|webOS|CrKey|AFT/.test(s)
          ? "televisor"
          : /Windows/.test(s)
            ? "Windows"
            : /Mac OS X|Macintosh/.test(s)
              ? "Mac"
              : /Linux/.test(s)
                ? "Linux"
                : "dispositivo";
  return `${browser} en ${os}`;
}
