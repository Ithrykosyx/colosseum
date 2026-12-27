import { useId, type ReactNode, type RefObject } from 'react';
import type { Weapon } from '@/vulcan/engine/weapons';
import styles from '@/vulcan/Vulcan.module.css';

type Charged = Exclude<Weapon, 'ember'>;

interface Look {
  /** From nothing to full. Each step is lighter, so that it can be told without color. */
  colors: readonly string[];
  /** Its silhouette lying on its side, drawn in white, in a space of 320 by 72. */
  shape: ReactNode;
  /** Drawn over it, in lines. */
  detail?: ReactNode;
}

const line = {
  fill: 'none',
  stroke: '#fff',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** What the twins both shoot, from its feathers to its point. */
const ARROW = <path d="M4 8h44l18 24H262L250 8 318 36 250 64 262 40H66L48 64H4L22 40V32Z" />;
const VANES = <path d="M14 14l16 18M28 12l16 20M14 58l16-18M28 60l16-20" />;

const LOOKS: Record<Charged, Look> = {
  /** The handle first, with leather around the grip, and the head last. */
  hammer: {
    colors: ['#6b1d14', '#c93413', '#f27a24', '#ffc552', '#fff8de'],
    shape: (
      <>
        <circle cx="12" cy="36" r="9" />
        <path d="M12 29H78L226 30V42L78 43H12Z" />
        <path d="M222 24h14v24h-14Z" />
        <path d="M238 4a4 4 0 0 1 4-4h66a4 4 0 0 1 4 4v11l-8 7v28l8 7v11a4 4 0 0 1-4 4h-66a4 4 0 0 1-4-4V57l8-7V22l-8-7Z" />
      </>
    ),
    detail: (
      <path d="M26 29l8 14M38 29l8 14M50 29l8 14M62 29l8 14M229 24v24M238 15h74M238 57h74M246 22h58M246 50h58" />
    ),
  },
  bolt: {
    colors: ['#2a2f7a', '#4f6cf0', '#7fc0ff', '#ffe46b', '#fffbe0'],
    shape: <path d="M4 44 104 6 94 27 210 4 198 27 318 32 176 68 191 44 82 68 98 43Z" />,
  },
  /** An arrow of the sun, from its feathers to its point. */
  arrows: {
    colors: ['#7a4310', '#d07a16', '#f5a92a', '#ffd75a', '#fffbdc'],
    shape: (
      <>
        {ARROW}
        <circle cx="222" cy="36" r="17" />
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            d="M222 14v-9"
            {...line}
            strokeWidth="5"
            transform={`rotate(${i * 45} 222 36)`}
          />
        ))}
      </>
    ),
    detail: VANES,
  },
  /** Under water from end to end. */
  quake: {
    colors: ['#0d3a6b', '#1573b8', '#2fa8dd', '#7fdcf2', '#ecfdff'],
    shape: (
      <>
        <path d="M6 31H226V41H6Z" />
        <path d="M218 24h14v24h-14Z" />
        <path d="M290 11H262C240 11 230 22 230 36S240 61 262 61H290" {...line} strokeWidth="9" />
        <path d="M230 31H292V41H230Z" />
        <path d="M284 0 318 11 284 22 291 11ZM284 25 320 36 284 47 291 36ZM284 50 318 61 284 72 291 61Z" />
      </>
    ),
    detail: (
      <path d="M8 36c9-6 18-6 27 0s18 6 27 0 18-6 27 0 18 6 27 0 18-6 27 0 18 6 27 0 18-6 27 0" />
    ),
  },
  abyss: {
    colors: ['#24123f', '#55299a', '#9155ec', '#79e6ae', '#eafff2'],
    shape: (
      <>
        <path d="M6 31H206V41H6Z" />
        <path d="M200 24h14v24h-14Z" />
        <path d="M296 9H254C226 9 212 20 212 36S226 63 254 63H296" {...line} strokeWidth="9" />
        <path d="M290 0 320 9 290 19ZM290 53 320 63 290 72Z" />
        <circle cx="262" cy="36" r="17" />
      </>
    ),
    detail: <path d="M262 26a10 10 0 1 1-10 10 6 6 0 0 1 6-6 4 4 0 0 1 4 4" />,
  },
  /** Apollo's arrow again, with his sister's moon on it: waxing, full and waning. */
  moon: {
    colors: ['#26305f', '#4a5cae', '#8398e6', '#c9d4ff', '#ffffff'],
    shape: (
      <>
        {ARROW}
        <circle cx="200" cy="36" r="21" />
        <path d="M186 10A26 26 0 0 0 186 62A29.500 29.500 0 0 1 186 10ZM214 10A26 26 0 0 1 214 62A29.500 29.500 0 0 0 214 10Z" />
      </>
    ),
    detail: (
      <>
        {VANES}
        <path d="M192 25a5 5 0 1 0 .01 0ZM208 35a6.500 6.500 0 1 0 .01 0ZM194 44a3 3 0 1 0 .01 0Z" />
      </>
    ),
  },
  spear: {
    colors: ['#4d431a', '#93802a', '#d1b13f', '#f5dd8a', '#fffdf0'],
    shape: (
      <>
        <path d="M2 36 30 29V43ZM28 32H232V40H28Z" />
        <path d="M222 26h12v20h-12Z" />
        <path d="M232 36C244 12 268 12 319 36 268 60 244 60 232 36Z" />
      </>
    ),
    detail: <path d="M240 36h70M96 32v8M104 32v8M112 32v8M120 32v8M128 32v8" />,
  },
  /** One feather, with the eye that is the last of it to open. */
  feathers: {
    colors: ['#123f3a', '#1c7f6e', '#2fb7a0', '#8fd8f2', '#f4fbff'],
    shape: (
      <>
        <path d="M4 34H210V38H4Z" />
        <path d="M60 36C120 6 190 0 262 0 304 0 319 18 319 36S304 72 262 72C190 72 120 66 60 36Z" />
      </>
    ),
    detail: (
      <>
        <path d="M90 36 122 16M120 36 158 9M152 36 192 5M184 36 220 6M90 36l32 20M120 36l38 27M152 36l40 31M184 36l36 30M60 36H220" />
        <ellipse cx="266" cy="36" rx="38" ry="25" />
        <ellipse cx="272" cy="36" rx="21" ry="14" />
      </>
    ),
  },
  /** Frost that grows along a twig until it is a flake. */
  winter: {
    colors: ['#1d4468', '#3d86bd', '#79bfe8', '#bfe6fb', '#ffffff'],
    shape: (
      <g {...line}>
        <path d="M6 36H250" strokeWidth="8" />
        <path
          d="M40 36 52 24M40 36 52 48M78 36 95 19M78 36 95 53M118 36 140 14M118 36 140 58M160 36 186 10M160 36 186 62M204 36 226 14M204 36 226 58"
          strokeWidth="7"
        />
        {Array.from({ length: 6 }, (_, i) => (
          <path
            key={i}
            d="M284 36V4M284 16 274 8M284 16 294 8"
            strokeWidth="6.500"
            transform={`rotate(${i * 60 + 30} 284 36)`}
          />
        ))}
      </g>
    ),
  },
};

/** The bar that shows how far something is charged, in the shape of what is being charged. */
export function Gauge({
  weapon,
  label,
  gauge,
  last,
}: {
  weapon: Charged;
  label: string;
  /** Its `--heat` is set for every frame, without going through React. */
  gauge: RefObject<HTMLDivElement | null>;
  /** Where the last throw left it, to do better by. */
  last: number | null;
}) {
  const id = useId();
  const { colors, shape, detail } = LOOKS[weapon];
  const picture = (part: 'all' | 'charged') => (
    <svg
      key={part}
      className={part === 'all' ? styles.scale : styles.glow}
      viewBox="0 0 320 72"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-${part}-colors`}>
          {colors.map((color, i) => (
            <stop key={color} offset={i / (colors.length - 1)} stopColor={color} />
          ))}
        </linearGradient>
        <mask
          id={`${id}-${part}-shape`}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="320"
          height="72"
        >
          <g fill="#fff">{shape}</g>
        </mask>
      </defs>
      <g mask={`url(#${id}-${part}-shape)`}>
        {part === 'all' && <rect width="320" height="72" fill="#0c0a10" />}
        <rect
          width="320"
          height="72"
          fill={`url(#${id}-${part}-colors)`}
          opacity={part === 'all' ? 0.42 : 1}
        />
        <g
          fill="none"
          stroke="#0c0a10"
          strokeWidth="2.500"
          strokeLinecap="round"
          opacity={part === 'all' ? 0.55 : 0.5}
        >
          {detail}
        </g>
      </g>
    </svg>
  );
  return (
    <div
      ref={gauge}
      className={styles.gauge}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
    >
      {picture('all')}
      {picture('charged')}
      {last !== null && <span className={styles.last} style={{ left: `${last * 100}%` }} />}
    </div>
  );
}
