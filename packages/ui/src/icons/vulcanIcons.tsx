import { icon, type IconProps } from '@colosseum/ui/icons/icons';

const CUBE = 'M12 2.500 20.500 7v10L12 21.500 3.500 17V7Z';
const EDGES = 'M3.500 7 12 11.500 20.500 7M12 11.500v10';
const POT =
  'M8.500 8.500h7M9.500 8.500v1.700C6.500 11.300 5 13.200 5 15.200c0 2.800 2.200 5 4.500 6.300h5c2.300-1.300 4.500-3.500 4.500-6.300 0-2-1.500-3.900-4.500-5V8.500';
const FLAME =
  'M12 1.800c2.200 1.700 2.600 3.200 1.900 4.700h-3.800c-.6-1.300 1.300-2.200 1.900-4.700Z';

/** What each block is, by its kind. */
export const BLOCK_ICONS = {
  timber: icon(
    <>
      <path d={CUBE} />
      <path d={EDGES} />
      <path d="M6 11v5.500M9 12.800v5.400M15 12.800v5.400M18 11v5.500" strokeWidth={1.1} />
    </>,
    <path d={CUBE} fill="#b57f4a" />,
  ),
  marble: icon(
    <>
      <path d={CUBE} />
      <path d={EDGES} />
      <path d="M5.500 11.500 8 14l-1 3M14.500 18l2-3.500 2-.7" strokeWidth={1.1} />
    </>,
    <path d={CUBE} fill="#e6e0d3" />,
  ),
  iron: icon(
    <>
      <path d={CUBE} />
      <path d={EDGES} />
      <path
        d="M6 10.700v.01M6 16v.01M9.500 12.500v.01M9.500 17.800v.01M14.500 12.500v.01M14.500 17.800v.01M18 10.700v.01M18 16v.01"
        strokeWidth={2}
      />
    </>,
    <path d={CUBE} fill="#8a90a0" />,
  ),
  fire: icon(
    <>
      <path d={POT} />
      <path d={FLAME} />
      <path d="M5.500 14h13M5.500 16.800h13" strokeWidth={1.1} />
    </>,
    <>
      <path d={`${POT}Z`} fill="#c4532c" />
      <path d={FLAME} fill="#ffb03a" />
    </>,
  ),
  gold: icon(
    <>
      <path d="M4 4h16v16H4Z" />
      <path d="M9 7.500c-3 2.500-3 7 0 9M15 7.500c3 2.500 3 7 0 9M12 8.500v7M10.700 8.500h2.600M10.700 15.500h2.600" />
    </>,
    <path d="M4 4h16v16H4Z" fill="#f0b93a" />,
  ),
  /** Her eyes, her teeth and the snakes. */
  gorgon: icon(
    <>
      <path d="M7 11.500c0-3 2-4.700 5-4.700s5 1.700 5 4.700c0 5-2 9.300-5 9.300s-5-4.300-5-9.300Z" />
      <path d="M8 8.500C5.500 8.500 6 5 3 6M9.500 7.200C8 5.500 9.800 4 7.500 2.500M12 6.800c-1-1.800 1-2.800 0-4.800M14.500 7.200c1.500-1.700-.3-3.200 2-4.700M16 8.500c2.500 0 2-3.500 5-2.500" />
      <path d="M9.200 11.800l1.600.8M14.800 11.800l-1.600.8M9.800 16.500h4.400" />
    </>,
    <path
      d="M7 11.500c0-3 2-4.700 5-4.700s5 1.700 5 4.700c0 5-2 9.300-5 9.300s-5-4.300-5-9.300Z"
      fill="#8fc46a"
    />,
  ),
  mist: icon(
    <path d="M3 8c2.500-2.200 4.500-2.200 6.500 0s4.500 2.200 6 .5M3 13c2.500-2.200 4.500-2.200 6.700 0s4.500 2.200 6.600 0 3.200-1.700 4.700-.5M6.500 18c2-1.800 4-1.800 5.800 0s3.700 1.700 5.700 0" />,
    <path d="M3 6h16.500v14H5Z" fill="#cfe6f0" />,
  ),
  /** The standard that a castle is there to keep. */
  eagle: icon(
    <>
      <path d="M12 3.500c-.8 0-1.300.6-1.300 1.500C8.500 4 5.500 3 2.500 3.500 3.500 7 6 9.500 9.700 10L9 12.300h6L14.300 10c3.700-.5 6.200-3 7.200-6.500-3-.5-6 .5-8.200 1.500 0-.9-.5-1.500-1.300-1.500Z" />
      <path d="M12 12.300v9.200M8.500 21.500h7M8.500 15h7v3.200h-7Z" />
    </>,
    <>
      <path
        d="M12 3.500c-.8 0-1.300.6-1.300 1.500C8.500 4 5.500 3 2.500 3.500 3.500 7 6 9.500 9.700 10L9 12.300h6L14.300 10c3.700-.5 6.200-3 7.200-6.500-3-.5-6 .5-8.200 1.500 0-.9-.5-1.500-1.300-1.500Z"
        fill="#f0b93a"
      />
      <path d="M8.500 15h7v3.200h-7Z" fill="#d8452a" />
    </>,
  ),
  hearth: icon(
    <>
      <path d="M4 12.500h16c-.5 3.500-3 5.300-6 5.700v3.300h-4v-3.300c-3-.4-5.500-2.200-6-5.700ZM7.500 21.500h9" />
      <path d="M12 2.500c3.500 3 4 6 2.200 10H9.800C8 8.500 10.500 7.500 12 2.500Z" />
    </>,
    <>
      <path
        d="M4 12.500h16c-.5 3.500-3 5.300-6 5.700v3.300h-4v-3.300c-3-.4-5.500-2.200-6-5.700Z"
        fill="#d9a24a"
      />
      <path
        d="M12 2.500c3.500 3 4 6 2.200 10H9.800C8 8.500 10.500 7.500 12 2.500Z"
        fill="#ff9a3a"
      />
    </>,
  ),
  adamant: icon(
    <path d="M3 4.500h18v3.700H3ZM6.500 8.200v13M10 8.200v13M14 8.200v13M17.500 8.200v13M5 21.200h14" />,
    <path
      d="M3 4.500h18v3.700H3ZM6.500 8.200h3.500v13H6.500ZM14 8.200h3.500v13H14Z"
      fill="#6d6a8c"
    />,
  ),
};

const HEAD = 'M3.500 4.500h5v2h7v-2h5v8h-5v-2h-7v2h-5Z';
const ANVIL =
  'M7 6.500h14V9c-3.500.3-5 1.500-5 4 0 1.700 1 2.800 3 3.500v3H7v-3c2-.7 3-1.800 3-3.500C10 10.500 6.500 9.800 2.500 9 2.800 7.200 4.500 6.500 7 6.500Z';

/** What he works with, and the ways to play. */
export const FORGE_ICONS = {
  hammer: icon(
    <path d={`${HEAD}M10.500 10.500v11h3v-11`} />,
    <>
      <path d={HEAD} fill="#ef621a" />
      <path d="M10.500 10.500v11h3v-11Z" fill="#b57f4a" />
    </>,
  ),
  tongs: icon(
    <path d="M6 21.500 14 10c1.500-2 1-4.500-1.500-6M18 21.500 10 10C8.500 8 9 5.500 11.500 4M12 12.800v.01" />,
    <path d="M9.500 2.500h5v4.500h-5Z" fill="#ef621a" />,
  ),
  anvil: icon(<path d={ANVIL} />, <path d={ANVIL} fill="#8a90a0" />),
  /** Full, with what it leaves behind it as it falls. */
  moon: icon(
    <>
      <circle cx="9.500" cy="14.500" r="6.700" />
      <path d="M15.500 7 20 2.500M17.800 11.500 21.500 7.800M12 4.700 14.700 2M7.500 12.500a1.500 1.500 0 1 0 .01 0ZM11.500 17v.01" />
    </>,
    <circle cx="9.500" cy="14.500" r="6.700" fill="#c9d3f5" />,
  ),
  /** Rays of the sun, flying side by side. */
  arrows: icon(
    <path d="M2.500 12H21M17.500 8.500 21 12l-3.500 3.500M4.500 5h11M12.500 2.200 15.500 5l-3 2.800M4.500 19h11M12.500 16.200l3 2.800-3 2.800" />,
    <path
      d="M17.500 8.500 21 12l-3.500 3.500ZM12.500 2.200 15.500 5l-3 2.800ZM12.500 16.200l3 2.800-3 2.800Z"
      fill="#f0c648"
    />,
  ),
  /** One order after another, on a tablet. */
  orders: icon(
    <>
      <path d="M5 3h14v18H5Z" />
      <path d="M8.500 7.500 10 9l2.500-3M8.500 13l1.500 1.500 2.500-3M15 8h1M15 13.500h1M8.500 18H16" />
    </>,
    <path d="M5 3h14v18H5Z" fill="#e3c56a" />,
  ),
  castles: icon(
    <path d="M2 21.500V8h2v2h1.500V8h2v2H9v11.500ZM15 21.500V10h1.500V8h2v2H20V8h2v13.500ZM4.500 21.500v-4h2v4M17.500 21.500v-4h2v4M12 3v4M10.300 5.300 12 7l1.700-1.700" />,
    <>
      <path d="M2 21.500V8h2v2h1.500V8h2v2H9v11.500Z" fill="#d8452a" />
      <path d="M15 21.500V10h1.500V8h2v2H20V8h2v13.500Z" fill="#2f86c4" />
    </>,
  ),
  /** What there is to win at the games. */
  games: icon(
    <>
      <path d="M6 5.500h12V9c0 4-2.500 6-6 6s-6-2-6-6ZM12 15v4M8 21.500h8M9 19h6" />
      <path d="M6 7H3c0 3 1 5 3.700 5.300M18 7h3c0 3-1 5-3.700 5.300" />
    </>,
    <path d="M6 5.500h12V9c0 4-2.500 6-6 6s-6-2-6-6Z" fill="#f0b93a" />,
  ),
  /** Blocks flying apart. */
  chaos: icon(
    <>
      <path d="M12 8.500l.9 2.100 2.300-.4-1.100 2 1.600 1.700-2.300.4-.2 2.300-1.700-1.500-2 1.100.4-2.300-2-1.200 2.200-.7Z" />
      <path d="M3 3.500l4-.7.700 4-4 .7ZM17.500 2.500l3.800 1.300-1.300 3.800-3.800-1.300ZM2.800 17.500l3.500-1.800 1.800 3.500-3.500 1.800ZM17.200 16.200l4 .4-.4 4-4-.4Z" />
    </>,
    <>
      <path
        d="M12 8.500l.9 2.100 2.300-.4-1.100 2 1.600 1.700-2.300.4-.2 2.300-1.700-1.500-2 1.100.4-2.300-2-1.200 2.200-.7Z"
        fill="#ffb03a"
      />
      <path d="M3 3.500l4-.7.700 4-4 .7ZM17.200 16.200l4 .4-.4 4-4-.4Z" fill="#b57f4a" />
      <path
        d="M17.500 2.500l3.800 1.300-1.300 3.800-3.800-1.300ZM2.800 17.500l3.500-1.800 1.800 3.500-3.500 1.800Z"
        fill="#e6e0d3"
      />
    </>,
  ),
  aim: icon(
    <path d="M12 5.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13ZM12 2v6M12 16v6M2 12h6M16 12h6" />,
  ),
};

const METALS = { 3: '#f0b93a', 2: '#cfd4de', 1: '#c98147' } as const;
export type MedalPlace = keyof typeof METALS;

/** Gold has one stroke on it, silver two and bronze three, so that no one needs the color. */
export function MedalIcon({
  place,
  size = 24,
  won = true,
}: IconProps & { place: MedalPlace; won?: boolean }) {
  const strokes = 4 - place;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={won ? '#2a1a05' : 'currentColor'}
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeDasharray={won ? undefined : '2.500 3'}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="10" fill={won ? METALS[place] : 'none'} />
      {won &&
        Array.from({ length: strokes }, (_, i) => {
          const x = 12 + (i - (strokes - 1) / 2) * 3.4;
          return <path key={i} d={`M${x} 8v8`} strokeWidth={2} />;
        })}
    </svg>
  );
}
