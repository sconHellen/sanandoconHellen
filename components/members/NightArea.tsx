import { NightSky } from "./NightSky";
import styles from "./NightArea.module.css";

/**
 * Hellen's night sky behind a page's content, as in Mi espacio: the public spaces use it so a
 * free meditation or breathing looks the same before and after buying.
 */
export function NightArea({ children }: { children: React.ReactNode }) {
  return (
    <div className={`theme-night ${styles.area}`}>
      <NightSky className={styles.sky} />
      <div className={`container ${styles.main}`}>{children}</div>
    </div>
  );
}
