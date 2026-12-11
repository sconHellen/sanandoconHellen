/**
 * Personalised meditation (decision of 2026-12-07): Hellen delivers within 8 days of the
 * buyer telling her what to work on. Change the numbers here only.
 */
export const CUSTOM_MEDITATION = {
  /** Days from the brief to the latest delivery. */
  dueDays: 8,
  /** Pack of meditations (service "custom_pack"): how many, and for how long they can be asked for. */
  packSize: 3,
  packValidMonths: 12,
  /**
   * Reminder to whoever paid and has not sent the form yet: one email, this many days after the
   * purchase, only for purchases younger than reminderMaxDays (so old orders never get it).
   */
  reminderDays: 3,
  reminderMaxDays: 30,
  /**
   * What the person shared about how they feel (the form answers) is erased this many months
   * after delivery, as promised in the form's permission box (Hellen, 2026-12-10). The audio stays.
   */
  answersRetentionMonths: 6,
  /**
   * "Pedir un cambio" (owners, 2026-12-11): allowed before delivery and up to this many days after
   * it; Hellen replies by email within changeReplyDays (a real person reads each one).
   */
  changeAfterDeliveryDays: 15,
  changeReplyDays: 5,
  minChange: 10,
  maxChange: 2000,
  /** Length limits of the form fields. */
  maxCallName: 60,
  maxIntention: 2000,
  minIntention: 20,
  /** Largest file Hellen can upload, audio or package (bytes). */
  maxUploadBytes: 300 * 1024 * 1024,
  /**
   * Formats accepted for the delivery, by extension: an audio file, or Hellen's package (.zip
   * with index.html, the voice and her music) shown with the space player and its scene.
   */
  uploadTypes: { mp3: "audio/mpeg", m4a: "audio/mp4", mp4: "video/mp4", wav: "audio/wav", zip: "application/zip" } as Record<string, string>,
} as const;

/**
 * Help shown at once when the form text contains crisis language (brief §9). Hispanic audience
 * plus Malta, where the business is. [PENDIENTE: que Hellen revise y amplíe la lista]
 */
export const CRISIS_RESOURCES: { country: string; line: string }[] = [
  { country: "Emergencias en cualquier país", line: "112 en Europa · 911 en América" },
  { country: "España", line: "024 (atención a la conducta suicida, 24 h)" },
  { country: "México", line: "800 911 2000 (Línea de la Vida)" },
  { country: "Estados Unidos", line: "988 (también en español)" },
  { country: "Argentina", line: "135 (Centro de Asistencia al Suicida)" },
  { country: "Chile", line: "*4141 (prevención del suicidio)" },
  { country: "Malta", line: "112 · 179 (línea de apoyo)" },
];
