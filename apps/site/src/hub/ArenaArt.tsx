import styles from '@/hub/ArenaArt.module.css';

const BAYS = Array.from({ length: 13 }, (_, index) => index);
/** Storeys from the ground up. The upper ones stop short, where the outer wall has fallen. */
const STOREYS = [
  { y: 196, from: 0 },
  { y: 140, from: 0 },
  { y: 84, from: 4 },
  { y: 28, from: 7 },
] as const;
const BAY_WIDTH = 60;
const STARS = [
  [40, 30, 1.6],
  [110, 62, 1],
  [170, 22, 1.3],
  [230, 70, 0.9],
  [300, 34, 1.5],
  [350, 12, 1],
  [70, 100, 0.9],
  [205, 110, 1.2],
  [420, 10, 1],
  [15, 72, 1.1],
  [270, 8, 0.8],
  [140, 96, 0.8],
  [-60, 50, 1.4],
  [-140, 120, 1],
  [-210, 36, 1.2],
  [-330, 90, 1.5],
  [-420, 24, 1],
  [860, 60, 1.3],
  [930, 130, 0.9],
  [1010, 30, 1.4],
  [1120, 96, 1.1],
  [1210, 44, 1],
] as const;

/** The Colosseum at night, under Artemis's moon. */
export function ArenaArt() {
  return (
    <svg
      className={styles.arena}
      viewBox="0 0 800 260"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      {STARS.map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} className={styles.star} />
      ))}
      <path d="M120 40a26 26 0 1 0 26 34a21 21 0 1 1-26-34Z" className={styles.moon} />
      {STOREYS.map(({ y, from }) =>
        BAYS.slice(from).map((bay) => {
          const x = 10 + bay * BAY_WIDTH;
          return (
            <g key={`${y}-${bay}`}>
              <rect x={x} y={y} width={BAY_WIDTH} height="56" className={styles.wall} />
              <path d={`M${x + 16} ${y + 56}v-24a14 14 0 0 1 28 0v24Z`} className={styles.arch} />
              <path
                d={`M${x} ${y + 4}h${BAY_WIDTH}M${x + 3} ${y + 8}v48`}
                className={styles.trim}
              />
            </g>
          );
        }),
      )}
      {/* Runs past both edges, to the sides of the widest screen. */}
      <rect x="-3000" y="252" width="6800" height="8" className={styles.ground} />
    </svg>
  );
}
