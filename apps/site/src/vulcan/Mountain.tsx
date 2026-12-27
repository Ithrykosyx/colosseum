import { useId } from 'react';
import { between, seeded } from '@colosseum/core/random';
import styles from '@/vulcan/Vulcan.module.css';

type Point = readonly [x: number, y: number];

const CRATER = { x: 600, y: 112, half: 44 };
const FOOT = 292;

/** Whole tenths, because a server and a browser may not agree on the last digits. */
const drawn = (points: readonly Point[]) =>
  `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

/** A place on the slope: from its left edge at -1 to its right at 1, and from the rim at 0 down. */
const slope = (across: number, down: number): Point => [
  CRATER.x + across * (CRATER.half + 420 * down ** 1.75),
  CRATER.y + (FOOT - CRATER.y) * down,
];

const DOWN = Array.from({ length: 13 }, (_, i) => i / 12);

/** Ridges with a lit side and a dark one, which run down from the rim and get wider. */
const RIDGES = (() => {
  const random = seeded(11);
  return Array.from({ length: 19 }, (_, i) => {
    const across = -0.98 + i * 0.108 + between(random, -0.03, 0.03);
    const top = random() * 0.12;
    const wander = between(random, -0.05, 0.05);
    const line = (width: number) =>
      DOWN.map((step) => {
        const down = top + (1 - top) * step;
        return slope(across + wander * step + width * step ** 0.7, down);
      });
    const [middle, left, right] = [line(0), line(-0.06), line(0.055)];
    return {
      lit: drawn([...middle, ...left.toReversed()]),
      dark: drawn([...middle, ...right.toReversed()]),
      strength: between(random, 0.5, 1),
    };
  });
})();

/** Where lava has found its way down, thinner the further it got. */
const LAVA = [
  { across: -0.42, far: 0.36, wide: 3.4, bend: 0.1 },
  { across: -0.12, far: 0.5, wide: 4.4, bend: -0.09 },
  { across: 0.3, far: 0.43, wide: 4, bend: 0.12 },
  { across: 0.62, far: 0.24, wide: 2.6, bend: -0.08 },
].map(({ across, far, wide, bend }) => {
  const line = DOWN.map((step) =>
    slope(across + bend * step + 0.035 * Math.sin(step * 13 + across * 9), far * step),
  );
  const side = (sign: number) =>
    line.map(([x, y], i): Point => [x + sign * wide * (1 - i / 12) ** 0.6, y]);
  return drawn([...side(-1), ...side(1).toReversed()]);
});

/** Smoke out of the crater, that the wind takes to the right as it spreads. */
const SMOKE = (() => {
  const random = seeded(5);
  return Array.from({ length: 46 }, (_, i) => {
    const up = i / 45;
    const spread = 34 + 26 * up;
    return {
      x: CRATER.x - 6 + 156 * up ** 1.5 + between(random, -spread, spread),
      y: CRATER.y + 12 - 138 * up + between(random, -7, 7),
      r: 15 + 34 * up + random() * 9,
      isLit: random() > up * 1.25,
    };
  }).toReversed();
})();

const STARS = (() => {
  const random = seeded(23);
  return Array.from({ length: 46 }, () => ({
    // Not behind the words on the left.
    x: 440 + random() * 760,
    y: 20 + random() * 130,
    r: 0.4 + random() ** 3 * 1.1,
  }));
})();

const SPARKS = (() => {
  const random = seeded(8);
  return Array.from({ length: 15 }, (_, i) => {
    const angle = Math.PI * (1.04 + (i / 14) * 0.92);
    const [near, far] = [between(random, 12, 26), between(random, 34, 62)];
    const at = (away: number) =>
      `${(601 + Math.cos(angle) * away).toFixed(1)} ${(249 + Math.sin(angle) * away).toFixed(1)}`;
    return `M${at(near)}L${at(far)}`;
  }).join('');
})();

const { x: X, y: Y, half: HALF } = CRATER;
/** The near side of the rim, which hides where the smoke and the lava begin. */
const RIM = `M${X - HALF} ${Y}C${X - 30} ${Y + 7} ${X - 22} ${Y + 6} ${X - 10} ${Y + 10}S${X + 14} ${Y + 7} ${X + 24} ${Y + 8} ${X + 36} ${Y + 5} ${X + HALF} ${Y}`;
const CAVE =
  'M494 298C490 280 499 268 502 253L513 243 517 226 531 216 540 200 560 194 574 183 598 180 617 184 636 183 650 195 667 203 675 219 689 229 692 246 703 256C704 272 712 282 709 298Z';
const HOLLOW =
  'M510 298C507 282 514 270 517 257L526 247 529 232 542 223 550 208 566 204 571 211 578 194 599 190 611 194 616 203 623 193 636 193 645 204 660 212 666 226 678 236 680 250 690 260C690 274 697 284 694 298Z';

/** The mountain Vulcan works under, between Greece and Rome. It is night there in either theme. */
export function Mountain() {
  const id = useId();
  const url = (name: string) => `url(#${id}-${name})`;
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 1200 320"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b0a18" />
          <stop offset="0.55" stopColor="#2a1a30" />
          <stop offset="0.85" stopColor="#5c2c33" />
        </linearGradient>
        <linearGradient id={`${id}-rock`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a3834" />
          <stop offset="0.35" stopColor="#35252b" />
          <stop offset="1" stopColor="#17111a" />
        </linearGradient>
        <linearGradient
          id={`${id}-lit`}
          x1="0"
          y1="112"
          x2="0"
          y2="292"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#c8694a" stopOpacity="0.75" />
          <stop offset="0.35" stopColor="#7d5356" stopOpacity="0.5" />
          <stop offset="1" stopColor="#4a3a48" stopOpacity="0.15" />
        </linearGradient>
        <linearGradient
          id={`${id}-lava`}
          x1="0"
          y1="112"
          x2="0"
          y2="215"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#fff0b0" />
          <stop offset="0.3" stopColor="#ffa63c" />
          <stop offset="1" stopColor="#d8300c" />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="#ff8a34" stopOpacity="0.7" />
          <stop offset="0.45" stopColor="#e0501e" stopOpacity="0.25" />
          <stop offset="1" stopColor="#c03010" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-ash`} cy="0.42">
          <stop offset="0" stopColor="#40353f" stopOpacity="0.85" />
          <stop offset="0.6" stopColor="#2a222d" stopOpacity="0.6" />
          <stop offset="1" stopColor="#1c1722" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-embers`} cy="0.7">
          <stop offset="0" stopColor="#d8693a" stopOpacity="0.6" />
          <stop offset="0.6" stopColor="#7a3a34" stopOpacity="0.35" />
          <stop offset="1" stopColor="#3a2430" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-forge`} cx="0.5" cy="0.72" r="0.62">
          <stop offset="0" stopColor="#ffe6a0" />
          <stop offset="0.3" stopColor="#ff9c3a" />
          <stop offset="0.7" stopColor="#a8380f" />
          <stop offset="1" stopColor="#3c130c" />
        </radialGradient>
        <linearGradient id={`${id}-steel`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6a5356" />
          <stop offset="1" stopColor="#1c1418" />
        </linearGradient>
        {/* Breaks up straight edges, so that they look like rock. */}
        <filter id={`${id}-rough`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035 0.05" numOctaves="4" seed="4" />
          <feDisplacementMap
            in="SourceGraphic"
            scale="13"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.05 0.035" numOctaves="5" seed="9" />
          <feDiffuseLighting surfaceScale="3.500" lightingColor="#fff" result="stone">
            <feDistantLight azimuth="250" elevation="48" />
          </feDiffuseLighting>
          <feComposite in="stone" in2="SourceAlpha" operator="in" />
        </filter>
        <filter id={`${id}-billow`} x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="4" seed="2" />
          <feDisplacementMap
            in="SourceGraphic"
            scale="34"
            xChannelSelector="R"
            yChannelSelector="G"
          />
          <feGaussianBlur stdDeviation="1.200" />
        </filter>
        <filter id={`${id}-soft`} x="-60%" y="-30%" width="220%" height="160%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      <rect width="1200" height="320" fill={url('sky')} />
      {STARS.map(({ x, y, r }) => (
        <circle key={x} cx={x.toFixed(1)} cy={y.toFixed(1)} r={r.toFixed(2)} fill="#f3e2c4" />
      ))}
      <ellipse cx="620" cy="100" rx="330" ry="130" fill={url('glow')} />

      {/* Ranges far behind it, paler the further away they are. */}
      <g filter={url('rough')}>
        <path
          d="M-20 232 60 206 118 218 190 184 262 212 330 196 420 226 800 224 868 190 930 210 1010 178 1082 206 1150 190 1220 214V330H-20Z"
          fill="#43283a"
        />
        <path
          d="M-20 258 90 232 170 246 280 222 380 250 830 248 920 224 1040 246 1130 226 1220 244V330H-20Z"
          fill="#2f1e2d"
        />
      </g>

      {/* The far side of the crater, and what comes out of it. */}
      <ellipse cx={X} cy={Y} rx={HALF} ry="9" fill="#7a2410" />
      <ellipse cx={X} cy={Y + 3} rx={HALF - 7} ry="6" fill={url('lava')} />
      <g filter={url('billow')}>
        {SMOKE.map(({ x, y, r, isLit }) => (
          <circle
            key={x}
            cx={x.toFixed(1)}
            cy={y.toFixed(1)}
            r={r.toFixed(1)}
            fill={url(isLit ? 'embers' : 'ash')}
          />
        ))}
      </g>

      <g filter={url('rough')}>
        <path
          d={`${RIM}${DOWN.map(
            (down) =>
              `L${slope(1, down)
                .map((at) => at.toFixed(1))
                .join(' ')}`,
          ).join('')}L1220 306V330H-20V306${DOWN.toReversed()
            .map(
              (down) =>
                `L${slope(-1, down)
                  .map((at) => at.toFixed(1))
                  .join(' ')}`,
            )
            .join('')}Z`}
          fill={url('rock')}
        />
        {RIDGES.map(({ lit, dark, strength }) => (
          <g key={lit} opacity={strength.toFixed(2)}>
            <path d={lit} fill={url('lit')} />
            <path d={dark} fill="#0d0910" opacity="0.55" />
          </g>
        ))}
      </g>
      <path
        d={`${RIM}${DOWN.map(
          (down) =>
            `L${slope(1, down)
              .map((at) => at.toFixed(1))
              .join(' ')}`,
        ).join('')}${DOWN.toReversed()
          .map(
            (down) =>
              `L${slope(-1, down)
                .map((at) => at.toFixed(1))
                .join(' ')}`,
          )
          .join('')}Z`}
        filter={url('grain')}
        opacity="0.5"
        style={{ mixBlendMode: 'soft-light' }}
      />

      <g>
        <g fill="#ff5a1a" opacity="0.75" filter={url('soft')}>
          {LAVA.map((d) => (
            <path key={d} d={d} stroke="#ff5a1a" strokeWidth="5" />
          ))}
        </g>
        <g filter={url('rough')}>
          {LAVA.map((d) => (
            <path key={d} d={d} fill={url('lava')} />
          ))}
        </g>
      </g>

      {/* The hills before it, with a temple on level ground and an aqueduct across from it. */}
      <path
        d="M-20 268C30 256 80 252 118 252H312C380 254 440 280 500 290H700C770 282 850 262 940 260S1120 262 1220 270V330H-20Z"
        fill="#0f0a14"
      />
      <g fill="#0f0a14">
        <path d="M144 200 214 172 284 200V206H144ZM150 206H278V213H150Z" />
        {Array.from({ length: 6 }, (_, i) => (
          <path key={i} d={`M${153 + i * 22.4} 213h10v29h-10Z`} />
        ))}
        <path d="M148 242H280V247H148ZM142 247H286V254H142Z" />
        <path
          fillRule="evenodd"
          d="M880 188H1220V276H880ZM892 276V222A15 15 0 0 1 922 222V276ZM936 276V222A15 15 0 0 1 966 222V276ZM980 276V222A15 15 0 0 1 1010 222V276ZM1024 276V222A15 15 0 0 1 1054 222V276ZM1068 276V222A15 15 0 0 1 1098 222V276ZM1112 276V222A15 15 0 0 1 1142 222V276ZM1156 276V222A15 15 0 0 1 1186 222V276Z"
        />
      </g>

      {/* A cave in the foot of the mountain, with the forge in it. */}
      <ellipse cx="601" cy="266" rx="210" ry="96" fill={url('glow')} />
      <g filter={url('rough')}>
        <path d={CAVE} fill="#1b1118" stroke="#6b3a2c" strokeWidth="2" />
        <path d={HOLLOW} fill={url('forge')} />
        <path
          d="M510 298C507 282 514 270 517 257L526 247 529 232 542 223 548 240 540 254 546 270 536 298ZM694 298C697 284 690 274 690 260L680 250 678 236 666 226 656 238 664 252 656 268 668 298Z"
          fill="#4a170c"
          opacity="0.75"
        />
        <path
          d="M476 302 482 286 498 279 514 284 524 302ZM512 304 520 293 534 292 542 304ZM726 302 720 284 704 277 690 285 684 302ZM692 304 684 294 670 293 662 304Z"
          fill="#140c12"
        />
      </g>
      <ellipse
        cx="601"
        cy="297"
        rx="112"
        ry="9"
        fill="#ff9c3a"
        opacity="0.35"
        filter={url('soft')}
      />
      <g transform="translate(0 6)">
        <path
          d="M548 252H646V257C644 264 636 267 626 268 619 270 617 274 619 280L630 286V297H572V286L583 280C586 273 583 269 576 268 563 266 552 262 548 252Z"
          fill={url('steel')}
        />
        <rect x="578" y="248" width="46" height="4.500" rx="1.500" fill="#ffd27a" />
        <g className={styles.striking}>
          <path d="M611 236H672V242H611Z" fill="#7a4a2c" />
          <path d="M592 230 594 226H609L611 230V245L609 248H594L592 245Z" fill="#8b7a80" />
          <path d="M592 245H611L609 248H594Z" fill="#ffb45a" />
        </g>
        <path
          className={styles.sparks}
          d={SPARKS}
          stroke="#ffe9a8"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
      {/* The ground, in front of the foot of the anvil. */}
      <path
        d="M370 330C400 318 440 308 480 301L505 299 532 300 561 298.500 590 299.500 622 298.500 651 300 680 299 706 300 724 302C764 308 804 318 834 330Z"
        fill="#0f0a14"
      />
    </svg>
  );
}
