import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, type ReactNode } from "react";
import { COOKIES, GUARANTEE, HEALTH, PRIVACY, TERMS, type LegalDoc } from "@/content/legal";
import { LEGAL_VERSIONS, NOTICE_VERSIONS } from "@/lib/legal/versions";
import styles from "./page.module.css";

const DOCS = {
  terminos: { doc: TERMS, version: LEGAL_VERSIONS.terms },
  privacidad: { doc: PRIVACY, version: LEGAL_VERSIONS.privacy },
  cookies: { doc: COOKIES, version: LEGAL_VERSIONS.cookies },
  salud: { doc: HEALTH, version: NOTICE_VERSIONS.health },
  garantia: { doc: GUARANTEE, version: NOTICE_VERSIONS.guarantee },
} as const satisfies Record<string, { doc: LegalDoc; version: string }>;

type DocKey = keyof typeof DOCS;
const isDoc = (v: string): v is DocKey => v in DOCS;

export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }): Promise<Metadata> {
  const { doc } = await params;
  if (!isDoc(doc)) return {};
  return { title: DOCS[doc].doc.title, alternates: { canonical: `/legal/${doc}` } };
}

// E-mail addresses, https:// URLs and "/legal/..." paths inside the texts become links.
const LINKS = /([\w.+-]+@[\w-]+\.[\w.]+[a-z])|(https:\/\/[^\s)]+[^\s).,])|(\/legal\/[a-z]+)/g;

function linkify(text: string): ReactNode {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(LINKS)) {
    out.push(text.slice(last, m.index));
    const [whole, email, url, path] = m;
    if (email) out.push(<a key={m.index} href={`mailto:${email}`}>{email}</a>);
    else if (url) out.push(<a key={m.index} href={url} target="_blank" rel="noopener noreferrer">{url}</a>);
    else if (path) out.push(<Link key={m.index} href={path}>{path === "/legal/salud" ? "Aviso de salud" : DOCS[path.slice(7) as DocKey]?.doc.title ?? path}</Link>);
    last = m.index + whole.length;
  }
  out.push(text.slice(last));
  return out.map((n, i) => <Fragment key={i}>{n}</Fragment>);
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  if (!isDoc(doc)) notFound();
  const { doc: d, version } = DOCS[doc];
  return (
    <article className={`container ${styles.doc}`}>
      <span className="eyebrow">Versión {version} · Última actualización: {d.updated}</span>
      <h1>{d.title}</h1>
      {d.intro?.map((p) => <p key={p}>{linkify(p)}</p>)}
      {d.sections.map((s) => (
        <section key={s.h} className={styles.section}>
          <h2>{s.h}</h2>
          {s.blocks.map((b, i) =>
            "p" in b ? (
              <p key={i}>{linkify(b.p)}</p>
            ) : (
              <ul key={i}>
                {b.list.map((li) => (
                  <li key={li}>{linkify(li)}</li>
                ))}
              </ul>
            ),
          )}
        </section>
      ))}
    </article>
  );
}
