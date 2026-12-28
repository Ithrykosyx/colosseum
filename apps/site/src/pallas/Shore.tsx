import { useId } from 'react';

const STARS = [
  [36, 40, 1.2],
  [104, 22, 1],
  [170, 66, 1.4],
  [214, 96, 1],
  [252, 26, 1.3],
  [318, 58, 1],
  [486, 24, 1.1],
  [560, 62, 1.3],
  [590, 20, 1],
  [628, 72, 1],
  [690, 26, 1.2],
  [764, 58, 1],
] as const;
/** Where each column of the temple stands. */
const COLUMNS = [0, 12, 24, 36, 48];

/** A coast that nobody holds yet, by night in either theme, with a ship on its way there. */
export function Shore() {
  const id = useId();
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 800 260"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1626" />
          <stop offset="1" stopColor="#1f4360" />
        </linearGradient>
      </defs>
      <rect width="800" height="260" fill={`url(#${id})`} />
      <g fill="#fdf3d3">
        {STARS.map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} />
        ))}
      </g>
      <rect y="212" width="800" height="48" fill="#12304a" />
      <path
        d="M0 218c60-4 110 4 170 0s120-3 180 1 130-4 200 0 160-3 250 0"
        stroke="#3d6d8f"
        fill="none"
      />
      <path d="M0 240c80 4 140-4 220 0s150 3 230-1 200 4 350 0" stroke="#2c5674" fill="none" />
      {/* Everything stands near the middle, as a narrow card shows nothing else. */}
      <path
        d="M0 260v-66c70-18 130-20 190-10 60 9 96 30 140 44 20 6 30 10 34 16v16Z"
        fill="#1d3b2c"
      />
      <path
        d="M188 188l10-28 10 28ZM210 192l12-34 12 34ZM236 198l10-28 10 28ZM262 208l9-24 9 24ZM150 186l11-30 11 30ZM118 186l9-26 9 26Z"
        fill="#2f5d3a"
      />
      <path
        d="M800 260v-70c-70-14-200-14-280 0-36 8-50 24-70 42-12 9-20 14-22 28Z"
        fill="#3a3a2c"
      />
      <g transform="translate(528 146) scale(0.7)" fill="#e9dcc0">
        <path d="M-8 14 28-6l36 20Z" />
        <path d="M-6 16h68v5H-6ZM-10 56h76v9h-76Z" />
        {COLUMNS.map((x) => (
          <path key={x} d={`M${x} 22h8v33h-8Z`} />
        ))}
      </g>
      <g transform="translate(378 190) scale(0.85)">
        <path d="M-4 34h62c-4 10-12 15-22 15H16C6 49-2 44-4 34Z" fill="#6b3d22" />
        <path d="M27 34V-2" stroke="#c9a877" strokeWidth="3" />
        <path d="M8 2h40c5 9 5 17 0 26H8c5-9 5-17 0-26Z" fill="#f4ecd8" />
        <path d="M25 3h7c5 8 5 16 0 24h-7c5-8 5-16 0-24Z" fill="#b3261e" />
      </g>
    </svg>
  );
}
