import styles from "./ToneArt.module.css";

export type Tone = "lavender" | "celeste" | "rose" | "sand";

/** The proposal's calm scheme (sun over three soft waves) in one of the four tones. */
export function ToneArt({ tone, className }: { tone: Tone; className?: string }) {
  return (
    <div className={`${styles.art} ${className ?? ""}`} data-tone={tone} aria-hidden="true">
      <svg viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice" focusable="false">
        <circle cx="300" cy="50" r="24" className={styles.sun} />
        {[0, 1, 2].map((i) => (
          <path key={i} className={styles.wave} d={`M10 ${90 + i * 16} C 110 ${60 + i * 16}, 220 ${120 + i * 16}, 390 ${86 + i * 16}`} />
        ))}
      </svg>
    </div>
  );
}
