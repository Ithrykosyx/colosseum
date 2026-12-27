import { useId } from 'react';
import type { IconProps } from '@colosseum/ui/icons/icons';

const STARS = [
  [14, 18, 0.9],
  [22, 9, 0.7],
  [37, 7, 1.1],
  [51, 17, 0.7],
  [57, 31, 1],
  [53, 46, 0.8],
  [41, 56, 1.1],
  [27, 57, 0.7],
  [12, 46, 1],
  [7, 32, 0.8],
  [25, 21, 0.6],
  [46, 50, 0.6],
] as const;

/** Artemis: the crescent moon strung as a bow, drawn against her night sky. */
export function ArtemisLogo({ size = 44 }: IconProps) {
  const sky = useId();
  const moon = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={sky} cx="0.35" cy="0.25" r="0.9">
          <stop offset="0" stopColor="#3b3f86" />
          <stop offset="0.55" stopColor="#171a45" />
          <stop offset="1" stopColor="#070817" />
        </radialGradient>
        <linearGradient id={moon} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#b9c3ea" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30.5" fill={`url(#${sky})`} stroke="#e0b252" strokeWidth="1.5" />
      {STARS.map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="#eef1ff" />
      ))}
      <g transform="rotate(-45 32 32)">
        <path d="M30 13A19 19 0 0 1 30 51A23 23 0 0 0 30 13Z" fill={`url(#${moon})`} />
        <path d="M30 13 19 32 30 51" fill="none" stroke="#dfe5ff" strokeWidth="0.9" />
        <path d="M17 32H53" stroke="#e0b252" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M58 32 49.5 27.8 51.8 32 49.5 36.2Z" fill="#e0b252" />
        <path
          d="M19 32 14.5 28.5M22 32 17.5 28.5M19 32 14.5 35.5M22 32 17.5 35.5"
          stroke="#e0b252"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
