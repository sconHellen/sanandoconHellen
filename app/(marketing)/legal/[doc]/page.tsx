import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LEGAL_VERSIONS, NOTICE_VERSIONS } from "@/lib/legal/versions";
import styles from "./page.module.css";

const DOCS = {
  terminos: { title: "Términos y condiciones", version: LEGAL_VERSIONS.terms },
  privacidad: { title: "Política de privacidad", version: LEGAL_VERSIONS.privacy },
  cookies: { title: "Política de cookies", version: LEGAL_VERSIONS.cookies },
  salud: { title: "Aviso de salud", version: NOTICE_VERSIONS.health },
  garantia: { title: "Garantía y cancelación", version: NOTICE_VERSIONS.guarantee },
} as const;

type DocKey = keyof typeof DOCS;
const isDoc = (v: string): v is DocKey => v in DOCS;

export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }): Promise<Metadata> {
  const { doc } = await params;
  if (!isDoc(doc)) return {};
  // Placeholder legal texts must not be indexed until the final versions are published.
  return { title: DOCS[doc].title, alternates: { canonical: `/legal/${doc}` }, robots: { index: false } };
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  if (!isDoc(doc)) notFound();
  const { title, version } = DOCS[doc];
  return (
    <article className={`container ${styles.doc}`}>
      <span className="eyebrow">Versión {version}</span>
      <h1>{title}</h1>
      <p className={styles.pending}>
        [PENDIENTE: texto legal definitivo. Responsable del tratamiento con sede en Malta; aplica el Reglamento General de
        Protección de Datos (RGPD).]
      </p>
      {doc === "terminos" ? (
        <>
          <h2>Derechos de autor</h2>
          <p className={styles.pending}>
            [PENDIENTE: cláusula definitiva. Puntos a cubrir: las meditaciones, respiraciones, voces, música, textos e imágenes son
            obra de Sanando con Hellen y están protegidos por derechos de autor; el acceso es una licencia personal e
            intransferible, solo para uso propio; no se permite grabar, descargar, copiar, compartir, revender ni publicar el
            contenido; las meditaciones personalizadas son solo para la persona que las pidió; el incumplimiento permite cerrar la
            cuenta sin reembolso.]
          </p>
        </>
      ) : null}
      {doc === "salud" ? (
        <>
          <h2>Lo que ofrecemos</h2>
          <p>
            Sanando con Hellen ofrece prácticas de bienestar y acompañamiento: meditaciones guiadas, respiraciones y sonidos. No
            diagnostica, no trata ninguna enfermedad y no sustituye la atención médica ni psicológica profesional.
          </p>
          <h2>Respiraciones intensas o con retención</h2>
          <p className={styles.pending}>
            [PENDIENTE: revisión legal y médica. Puntos a cubrir: consulta a tu médico antes de hacerlas si estás embarazada o
            tienes epilepsia, problemas del corazón o de presión, crisis de pánico, glaucoma o una cirugía reciente; escucha a tu
            cuerpo y, si sientes mareo u hormigueo, vuelve a respirar normal y descansa; nunca practiques manejando ni dentro del
            agua; ante la duda, elige una práctica más suave.]
          </p>
          <h2>Meditaciones que tocan emociones</h2>
          <p>
            Algunas meditaciones pueden despertar emociones fuertes. Puedes pausar o detenerte cuando lo necesites. Si ahora mismo
            te sientes en crisis o piensas en hacerte daño, contacta a los servicios de emergencia de tu país.
          </p>
        </>
      ) : null}
      {doc === "garantia" ? (
        <>
          <h2>7 días de garantía</h2>
          <p>
            Si no es para ti, escríbenos dentro de los 7 días después de tu compra y te devolvemos el dinero. Hotmart gestiona el
            reembolso.
          </p>
          <h2>Cancelación</h2>
          <p>
            Cancela cuando quieras desde tu cuenta de Hotmart, en Mis compras. Conservas el acceso hasta el final del periodo que
            ya pagaste.
          </p>
          <h2>Derecho de desistimiento</h2>
          <p className={styles.pending}>
            [PENDIENTE: revisión legal. Puntos a cubrir: al pedir acceso inmediato al contenido digital y empezar a usarlo, la
            persona renuncia al derecho de desistimiento de 14 días; la garantía de 7 días se mantiene.]
          </p>
          <h2>Meditaciones personalizadas</h2>
          <p>
            Se crean a medida. Una vez que Hellen empieza a prepararla, no se puede devolver. La recibes en tu correo en un máximo
            de 8 días.
          </p>
        </>
      ) : null}
    </article>
  );
}
