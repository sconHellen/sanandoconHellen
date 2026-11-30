import Link from "next/link";
import styles from "@/app/admin/(panel)/panel.module.css";

/** Previous / next links that keep the other query parameters. */
export function Pager({ path, params, page, hasMore }: { path: string; params: Record<string, string | undefined>; page: number; hasMore: boolean }) {
  const href = (p: number) => {
    const q = new URLSearchParams(Object.entries({ ...params, pagina: p ? String(p + 1) : undefined }).filter((e): e is [string, string] => Boolean(e[1])));
    const s = q.toString();
    return s ? `${path}?${s}` : path;
  };
  if (!page && !hasMore) return null;
  return (
    <nav className={styles.pager} aria-label="Páginas">
      {page > 0 ? <Link href={href(page - 1)}>← Anteriores</Link> : <span />}
      {hasMore ? <Link href={href(page + 1)}>Siguientes →</Link> : null}
    </nav>
  );
}

export const pageFrom = (v: string | undefined) => Math.max(0, Math.min(1000, (Number.parseInt(v ?? "1", 10) || 1) - 1));
