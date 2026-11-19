import type { CSSProperties } from "react";

import styles from "./SeasonalSnow.module.css";

const flakes = [
  [3, 19, -8], [9, 25, -19], [15, 21, -2], [21, 27, -14],
  [27, 18, -11], [34, 26, -4], [40, 23, -17], [47, 20, -8],
  [53, 28, -22], [60, 25, -12], [66, 22, -3], [73, 18, -15],
  [79, 27, -8], [85, 20, -18], [91, 24, -11], [97, 21, -5],
];

export default function SeasonalSnow() {
  return (
    <div className={styles.snow} aria-hidden="true">
      {flakes.map(([left, duration, delay]) => (
        <span
          key={left}
          className={styles.flake}
          style={{
            left: `${left}%`,
            animationDuration: `${duration}s`,
            animationDelay: `${delay}s`,
          } satisfies CSSProperties}
        />
      ))}
    </div>
  );
}
