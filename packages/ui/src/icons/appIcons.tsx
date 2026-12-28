import type { ReactNode } from 'react';
import type { AppId } from '@colosseum/core/apps';

/** Scan returns around a void. Integer maths keeps server and browser identical. */
function scan(count: number, isVoid: (x: number, y: number) => boolean) {
  const dots: { x: number; y: number; bright: boolean }[] = [];
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647);
  for (let i = 0; i < count; i++) {
    const x = 4 + (next() % 88);
    const y = 4 + (next() % 88);
    if (!isVoid(x, y)) dots.push({ x, y, bright: next() % 3 === 0 });
  }
  return dots;
}

const EREBUS_DOTS = scan(620, (x, y) => {
  const head = (x - 48) ** 2 + (y - 32) ** 2 < 90;
  const neck = Math.abs(x - 48) < 4 && y >= 38 && y < 48;
  const shoulders = y >= 45 && y < 56 && Math.abs(x - 48) < 8 + (y - 45);
  const body = y >= 56 && Math.abs(x - 48) < 18 - Math.floor((y - 56) / 8);
  return head || neck || shoulders || body;
});

const EREBUS_FACE_DOTS = scan(200, (x, y) => {
  const head = (x - 48) ** 2 + (y - 44) ** 2 < 1000;
  const shoulders = y >= 70 && Math.abs(x - 48) < 14 + (y - 70) * 1.5;
  return head || shoulders;
});

function ErebusArt() {
  return (
    <>
      <rect width="96" height="96" fill="#000" />
      {EREBUS_DOTS.map(({ x, y, bright }, index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={bright ? 0.9 : 0.6}
          fill={bright ? '#eaf0ff' : '#5c86e6'}
        />
      ))}
      <circle cx="44.5" cy="31" r="1.7" fill="#ff2a2a" />
      <circle cx="51.5" cy="31" r="1.7" fill="#ff2a2a" />
    </>
  );
}

/** The same figure from close by, since from afar its eyes are lost in a browser tab. */
function ErebusFace() {
  return (
    <>
      <rect width="96" height="96" fill="#000" />
      {EREBUS_FACE_DOTS.map(({ x, y, bright }, index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={bright ? 3 : 2.4}
          fill={bright ? '#eaf0ff' : '#5c86e6'}
        />
      ))}
      <circle cx="35" cy="43" r="9" fill="#ff2a2a" />
      <circle cx="61" cy="43" r="9" fill="#ff2a2a" />
    </>
  );
}

/** The stolen fire, cut into facets like the wallpapers it makes. */
const PROMETHEUS_FACETS: readonly [points: string, color: string][] = [
  ['0,0 58,0 0,46', '#2a1a45'],
  ['58,0 96,0 96,34', '#1d1233'],
  ['0,46 0,96 38,96', '#22153a'],
  ['96,34 96,96 58,96', '#2a1a45'],
  ['50,8 62,31 48,38', '#d8452a'],
  ['50,8 48,38 40,25', '#a92b26'],
  ['62,31 75,50 60,56', '#c93a28'],
  ['62,31 60,56 48,38', '#f07a32'],
  ['40,25 48,38 33,40', '#cf3e29'],
  ['33,40 48,38 40,58', '#ee7230'],
  ['33,40 40,58 22,53', '#b83227'],
  ['22,53 40,58 24,71', '#d94c2b'],
  ['48,38 60,56 40,58', '#fbc14e'],
  ['75,50 72,71 60,56', '#a92b26'],
  ['60,56 72,71 49,75', '#f08a36'],
  ['40,58 60,56 49,75', '#ffe9a6'],
  ['40,58 49,75 24,71', '#f59a3c'],
  ['24,71 49,75 38,88', '#cf3e29'],
  ['49,75 58,88 38,88', '#f5a742'],
  ['49,75 72,71 58,88', '#d8452a'],
];

function PrometheusArt() {
  return (
    <>
      <rect width="96" height="96" fill="#231640" />
      {PROMETHEUS_FACETS.map(([points, color]) => (
        <polygon key={points} points={points} fill={color} stroke={color} strokeWidth="0.4" />
      ))}
    </>
  );
}

/** A drop of the pool of memory, bearing the letter her name begins with. */
function MnemosyneArt() {
  return (
    <>
      <rect width="96" height="96" fill="#0d3140" />
      <path d="M0 64H96V96H0Z" fill="#0a5563" />
      {[40, 28, 16].map((rx) => (
        <ellipse
          key={rx}
          cx="48"
          cy="78"
          rx={rx}
          ry={rx / 4}
          fill="none"
          stroke="#8fd8d2"
          strokeWidth="1.8"
          opacity={1 - rx / 60}
        />
      ))}
      <path d="M48 8C53 22 69 32 69 48A21 21 0 0 1 27 48C27 32 43 22 48 8Z" fill="#e0b252" />
      <path d="M48 8C43 22 27 32 27 48A21 21 0 0 0 38 66.5C33 48 41 26 48 8Z" fill="#f3d48c" />
      <path
        d="M39 58V39L48 50 57 39V58"
        fill="none"
        stroke="#0d3140"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

/** Temperance: a cup filled just enough, in the quiet light of dawn. */
function SophrosyneArt() {
  return (
    <>
      <rect width="96" height="96" fill="#3b2a4f" />
      <circle cx="48" cy="44" r="38" fill="#6a4263" />
      <circle cx="48" cy="44" r="27" fill="#b0626a" />
      <circle cx="48" cy="44" r="16" fill="#f0a878" />
      <path d="M0 78H96V96H0Z" fill="#241a35" />
      <path
        d="M24 46H15C10 46 10 57 19 57H28M72 46H81C86 46 86 57 77 57H68"
        fill="none"
        stroke="#f3e6cf"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M20 40H76C76 57 64 66 48 66S20 57 20 40Z" fill="#f3e6cf" />
      <path d="M25 47H71C69 56 60 61 48 61S27 56 25 47Z" fill="#2f7f86" />
      <path d="M45 65H51V76H63V81H33V76H45Z" fill="#f3e6cf" />
    </>
  );
}

/** Her helmet, over the hexagons the land is made of. */
function PallasArt() {
  return (
    <>
      <rect width="96" height="96" fill="#18324a" />
      <path d="M48 3 87 25.500V70.500L48 93 9 70.500V25.500Z" fill="#a9c46c" />
      <path d="M48 48 9 70.500V25.500L48 3Z" fill="#2f5d3a" />
      <path d="M48 48 87 70.5 48 93 9 70.500Z" fill="#e3c56a" />
      <path
        d="M48 3 87 25.500V70.500L48 93 9 70.500V25.500Z"
        fill="none"
        stroke="#0d1c2a"
        strokeWidth="2.5"
      />
      <path
        d="M17 47C17 21 30 8 48 8S79 21 79 47L70 44C70 28 61 19 48 19S26 28 26 44Z"
        fill="#b3261e"
        stroke="#0d1c2a"
        strokeWidth="2.500"
        strokeLinejoin="round"
      />
      <path
        d="M48 21C35 21 27 31 27 46 27 60 29 71 35 82L45 87H51L61 82C67 71 69 60 69 46 69 31 61 21 48 21Z"
        fill="#f0d48a"
        stroke="#0d1c2a"
        strokeWidth="2.500"
        strokeLinejoin="round"
      />
      <path
        d="M31 47C37 43.500 44 45 48 50 52 45 59 43.500 65 47 64 54 59 58 52.500 58.500L51.500 63V88H44.500V63L43.500 58.500C37 58 32 54 31 47Z"
        fill="#0d1c2a"
      />
      <path d="M48 22V42" stroke="#0d1c2a" strokeWidth="2" strokeLinecap="round" />
      <path d="M46.200 46H49.800L51 66H45Z" fill="#f0d48a" />
    </>
  );
}

/** A hammer at white heat over his anvil. */
function VulcanArt() {
  const sparks = [
    [20, 40],
    [28, 27],
    [15, 56],
    [77, 38],
    [83, 54],
    [70, 24],
  ] as const;
  return (
    <>
      <rect width="96" height="96" fill="#2a1420" />
      <path d="M0 96V74L30 50 44 57 52 52 66 60 96 80V96Z" fill="#431c26" />
      <circle cx="48" cy="55" r="27" fill="#b8260f" />
      <circle cx="48" cy="55" r="19" fill="#ef621a" />
      <path
        d="M24 60H72V67C62 68 58 72 58 78L67 83V89H29V83L38 78C38 72 33 69 12 66 13 61 18 60 24 60Z"
        fill="#5d6275"
        stroke="#150a10"
        strokeWidth="2.500"
        strokeLinejoin="round"
      />
      <g transform="rotate(-24 48 38)" stroke="#150a10" strokeWidth="2.500" strokeLinejoin="round">
        <path d="M44.500 2H51.500V30H44.500Z" fill="#b57f4a" />
        <path d="M30 28H66V50H30Z" fill="#ffbf47" />
        <path d="M27 25H36V53H27ZM60 25H69V53H60Z" fill="#fff8de" />
      </g>
      {sparks.map(([x, y]) => (
        <path
          key={x}
          d={`M${x} ${y - 4}l1.300 2.700 2.700 1.300-2.700 1.300-1.300 2.700-1.300-2.700-2.700-1.300 2.700-1.300Z`}
          fill="#ffd85a"
        />
      ))}
    </>
  );
}

/** Where three roads meet under the moon, with Hecate's torches on either side. */
function TriviaArt() {
  return (
    <>
      <rect width="96" height="96" fill="#1d1436" />
      <path d="M0 58C18 50 34 52 48 55 62 52 78 50 96 58V96H0Z" fill="#33235c" />
      <path
        d="M42 96 45 68 4 60 5 56 47 60 47 44H49L49 60 91 56 92 60 51 68 54 96Z"
        fill="#d9c39a"
        stroke="#1d1436"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="48" cy="27" r="16" fill="#f3e7c0" />
      <path d="M56 13.100A16 16 0 0 1 56 40.900 18 18 0 0 0 56 13.100Z" fill="#c9b6e8" />
      {[20, 76].map((x) => (
        <g key={x} transform={`translate(${x} 0)`} strokeLinejoin="round">
          <path d="M-4 56H4L2 86H-2Z" fill="#8a5a34" stroke="#1d1436" strokeWidth="2" />
          <path d="M-7 51H7L4.500 58H-4.500Z" fill="#e0b252" stroke="#1d1436" strokeWidth="2" />
          <path
            d="M0 27C7 34 9 39 8 44A8 8 0 0 1-8 44C-8.500 40-6 37-4 35-3.500 37-2.500 38-1.500 38.500-2.500 34-2 30 0 27Z"
            fill="#ff8f2e"
          />
          <path
            d="M0 38C3 41 4 43.500 3.500 46A3.500 3.500 0 0 1-3.500 46C-3.500 43-1 41 0 38Z"
            fill="#ffe07a"
          />
        </g>
      ))}
    </>
  );
}

const ART: Record<AppId, () => ReactNode> = {
  erebus: ErebusArt,
  prometheus: PrometheusArt,
  mnemosyne: MnemosyneArt,
  sophrosyne: SophrosyneArt,
  pallas: PallasArt,
  vulcan: VulcanArt,
  trivia: TriviaArt,
};

/** With `tab`, it is drawn to be told apart at the size of a browser tab. */
export function AppArt({ app, tab = false }: { app: AppId; tab?: boolean }) {
  const Art = tab && app === 'erebus' ? ErebusFace : ART[app];
  return (
    <svg width="100%" height="100%" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <Art />
    </svg>
  );
}
