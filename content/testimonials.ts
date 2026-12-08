/** Testimonials with permission (DECISIONS.md, 2026-11-15). Words exactly as given. */
export interface Testimonial {
  text: string;
  who: string;
  /** Hidden ones stay here, with the reason, until the owners decide. */
  visible: boolean;
  note?: string;
}

export const TESTIMONIALS: Testimonial[] = [
  {
    text: "La experiencia resultó sumamente acogedora desde mi ingreso a la sesión. Durante el proceso terapéutico experimenté una liberación emocional significativa, y regresé a casa con una profunda sensación de paz y bienestar.",
    who: "Andrea · Terapia con cuencos tibetanos",
    visible: true,
  },
  {
    text: "Amé la sonoterapia. De verdad me restauró los dolores musculares del hombro: siempre vengo en el bus con mucho dolor y ayer venía como si no tuviera nada. En los años de mi lesión he ido a muchas terapias y ninguna como esta, y eso que aún no sé meditar bien.",
    who: "Enoc · Sesión de sonoterapia",
    visible: true,
    note: "Habla de aliviar un dolor físico; Hellen pidió publicarlo (2026-12-08). Va junto al aviso de que no sustituye la atención médica.",
  },
  {
    text: "Hellen, quería agradecerte por tu acompañamiento en el proceso de sanar mi sistema nervioso y mi sueño. La terapia con cuencos me ayudó muchísimo, la meditación guiada fue muy relajante y sobre todo sus consejos y el seguimiento que me brindaste más allá de la terapia.",
    who: "Susana · Terapia con cuencos y meditación guiada",
    visible: true,
  },
];
