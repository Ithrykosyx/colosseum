import { useId } from 'react';

const STARS = [
  [40, 34, 1.4],
  [92, 78, 1],
  [138, 26, 1.1],
  [196, 60, 1.5],
  [250, 22, 1],
  [286, 84, 1.1],
  [516, 30, 1.2],
  [552, 80, 1],
  [606, 46, 1.5],
  [662, 22, 1],
  [704, 72, 1.3],
  [760, 38, 1],
] as const;

/** Three roads that meet at night between Hecate's torches. It is night here in either theme. */
export function Crossroads() {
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
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#110c26" />
          <stop offset="1" stopColor="#3b2867" />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="#ff9d3b" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ff9d3b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="800" height="260" fill={`url(#${id}-sky)`} />
      {STARS.map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill="#f3e7c0" />
      ))}
      <path
        d="M0 190C90 150 180 176 270 168 350 160 450 160 530 168 620 176 710 150 800 190V260H0Z"
        fill="#21173f"
      />
      <path d="M0 214C160 186 300 192 400 192S640 186 800 214V260H0Z" fill="#170f2e" />
      <path
        d="M346 260 384 206 0 236V224L388 196 392 172H408L412 196 800 224V236L416 206 454 260Z"
        fill="#8b7650"
      />
      {[240, 560].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <circle cy="148" r="74" fill={`url(#${id}-glow)`} />
          <path d="M-4 168H4L3 232H-3Z" fill="#6d4526" />
          <path d="M-9 160H9L5 172H-5Z" fill="#d9a441" />
          <path
            d="M0 122C9 132 12 140 11 148A11 11 0 0 1-11 149C-12 143-8 138-5 135-4 139-3 141-1 142-3 134-2 128 0 122Z"
            fill="#ff8f2e"
          />
          <path d="M0 139C4 144 6 148 5 152A5 5 0 0 1-5 152C-5 148-2 144 0 139Z" fill="#ffe07a" />
        </g>
      ))}
    </svg>
  );
}
