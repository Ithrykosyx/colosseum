import type { ReactNode } from 'react';
import type { Weapon } from '@/vulcan/engine/weapons';
import styles from '@/vulcan/Vulcan.module.css';

const spokes = (count: number, d: string) =>
  Array.from({ length: count }, (_, i) => (
    <path key={i} d={d} transform={`rotate(${(i * 360) / count})`} />
  ));

/** What marks the spot, in lines around 0,0. The parts that turn are in a group of their own. */
const MARKS: Record<
  Weapon,
  { size: number; color: string; still?: ReactNode; turning?: ReactNode }
> = {
  hammer: {
    size: 48,
    color: '#fff6df',
    still: <path d="M0-13a13 13 0 1 0 .01 0ZM0-21V-8M0 8V21M-21 0H-8M8 0H21M0 0h.01" />,
  },
  /** From above, down onto a spot. */
  bolt: {
    size: 76,
    color: '#ffe46b',
    still: (
      <path d="M4-34-7-15H1L-4 0 9-20H1L7-34M-20 0c0 5 9 9 20 9s20-4 20-9-6-8-13-8.700M-20 0c0-5 5-7.500 11-8.500M-29 0c0 8 13 14 29 14S29 8 29 0" />
    ),
  },
  arrows: {
    size: 44,
    color: '#ffd75a',
    still: (
      <>
        <path d="M0-7a7 7 0 1 0 .01 0ZM0 0h.01" />
        {spokes(8, 'M0-12V-17')}
      </>
    ),
  },
  // What it shakes is shown on the ground.
  quake: { size: 0, color: '#fff' },
  abyss: {
    size: 84,
    color: '#c9a4ff',
    still: <path d="M0 0h.01" />,
    turning: spokes(3, 'M0-6C12-8 18-18 13-29M0-34A34 34 0 0 1 22-26'),
  },
  /** Her moon, with a crescent on each side of it. */
  moon: {
    size: 88,
    color: '#e6ecff',
    still: (
      <path d="M0-24a24 24 0 1 0 .01 0ZM0-6V6M-6 0H6M-34-17a38 38 0 0 0 0 34 30 30 0 0 1 0-34ZM34-17a38 38 0 0 1 0 34 30 30 0 0 0 0-34Z" />
    ),
  },
  spear: {
    size: 76,
    color: '#ffe9ad',
    still: (
      <path d="M0-9 9 0 0 9-9 0ZM0 0h.01M-34 0H-15M15 0H34M0-34V-15M0 15V34M-20-20l6 6M20-20l-6 6M-20 20l6-6M20 20l-6-6" />
    ),
  },
  /** One of the hundred eyes. */
  feathers: {
    size: 76,
    color: '#8ff0d6',
    still: (
      <path d="M-32 0C-18-18 18-18 32 0 18 18-18 18-32 0ZM0-11a11 11 0 1 0 .01 0ZM0-4a4 4 0 1 0 .01 0ZM-20-15l-5-8M-7-20l-2-9M7-20l2-9M20-15l5-8" />
    ),
  },
  ember: {
    size: 72,
    color: '#ffc04a',
    still: (
      <>
        <path d="M0 0h.01M0-12a12 12 0 1 0 .01 0Z" />
        {spokes(8, 'M-5-18C-5-24-1-25 0-32 5-27 6-22 4-18')}
      </>
    ),
  },
  winter: {
    size: 84,
    color: '#d4f0ff',
    still: <path d="M0 0h.01" />,
    turning: spokes(6, 'M0-8V-36M0-20l-7-6M0-20l7-6M0-29l-5-5M0-29l5-5'),
  },
};

export function Reticle({ weapon }: { weapon: Weapon }) {
  const { size, color, still, turning } = MARKS[weapon];
  if (!size) return null;
  const half = size / 2;
  return (
    <svg
      viewBox={`${-half} ${-half} ${size} ${size}`}
      width={size}
      height={size}
      style={{ marginLeft: -half, marginTop: -half }}
    >
      {['back', 'front'].map((layer) => (
        <g key={layer} data-layer={layer} stroke={layer === 'front' ? color : undefined}>
          {still}
          <g className={styles.turning}>{turning}</g>
        </g>
      ))}
    </svg>
  );
}
