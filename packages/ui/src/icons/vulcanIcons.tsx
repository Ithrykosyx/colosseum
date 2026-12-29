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
  /** A poured block with stones in it, and a crack through it. */
  concrete: icon(
    <>
      <path d="M3.500 5h17v14h-17Z" />
      <path d="M13 5l-2.200 3.600 2.700 3-2.700 3.200L12.500 19M13.500 11.600l3.500 1.700 1 2.500M10.800 8.600 7.500 9.500" />
      <path
        d="M6.500 7.500v.01M6.500 13v.01M8.500 16.300v.01M16.500 8v.01M18 10.500v.01M15 16.500v.01"
        strokeWidth={2}
      />
    </>,
    <path d="M3.500 5h17v14h-17Z" fill="#a5a197" />,
  ),
  /** A shield, and what bounces off it. */
  bronze: icon(
    <>
      <circle cx="9.500" cy="13" r="7" />
      <circle cx="9.500" cy="13" r="2.300" />
      <path d="M15 7.500 20.500 2.500M20.500 2.500h-4M20.500 2.500v4" />
    </>,
    <circle cx="9.500" cy="13" r="7" fill="#dc9a48" />,
  ),
  /** The one stone in an arch that all the others lean on. */
  keystone: icon(
    <>
      <path d="M2.500 20.500v-6a9.500 9.500 0 0 1 19 0v6h-4.700v-6a4.800 4.800 0 0 0-9.600 0v6Z" />
      <path d="M8.800 4.300 10.500 10h3l1.700-5.700" />
    </>,
    <>
      <path
        d="M2.500 20.500v-6a9.500 9.500 0 0 1 19 0v6h-4.700v-6a4.800 4.800 0 0 0-9.600 0v6Z"
        fill="#e6e0d3"
      />
      <path d="M8.800 5.300 10.500 10h3l1.700-4.700c-2-1-4.400-1-6.400 0Z" fill="#b04a60" />
    </>,
  ),
  /** A hammer that comes back, within a wreath. */
  laurel: icon(
    <>
      <path d="M3 3h18v18H3Z" />
      <path d="M7 7.200c-2 3-2 6.600 0 9.600M17 7.200c2 3 2 6.600 0 9.600" />
      <path d="M12 11.500v5.800" strokeWidth={2} />
      <path d="M9.200 7.200h5.600v4H9.200Z" />
    </>,
    <>
      <path d="M3 3h18v18H3Z" fill="#b583da" />
      <path d="M9.200 7.200h5.600v4H9.200Z" fill="#fff3d6" />
    </>,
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
  /** Something a god has not revealed yet, under a seal. */
  secret: icon(
    <>
      <path d="M12 1.800 20.800 6.900V17.100L12 22.200 3.200 17.100V6.900Z" />
      <path d="M8.900 9.300C8.900 7.300 10.200 6.300 12 6.300s3.100 1.100 3.100 2.900c0 2.300-3.100 2.500-3.100 4.900M12 17.400v.1" />
    </>,
    <path d="M12 1.800 20.800 6.900V17.100L12 22.200 3.200 17.100V6.900Z" fill="#4b3a78" />,
    <path
      d="M8.900 9.300C8.900 7.300 10.200 6.300 12 6.300s3.100 1.100 3.100 2.900c0 2.300-3.100 2.500-3.100 4.900M12 17.400v.1"
      stroke="#f6dc94"
      strokeWidth={2.2}
    />,
  ),
  /** The tower is built up again. */
  rebuild: icon(
    <>
      <path d="M8.500 11h7v5h-7ZM7 16h10v4.500H7ZM12 16v4.500" />
      <path d="M4 12.500A8.500 8.500 0 0 1 18.500 6.300M19.300 2.300v4.400h-4.400" />
    </>,
    <>
      <path d="M8.500 11h7v5h-7Z" fill="#f0b93a" />
      <path d="M7 16h10v4.500H7Z" fill="#b57f4a" />
    </>,
  ),
  /** Over this tower and on to the next one. */
  skip: icon(
    <>
      <path d="M3 12h6v9H3ZM3 16.500h6M15.500 9.500h6V21h-6ZM15.500 15.200h6" />
      <path d="M5 8.500C7 3.500 13 2.200 16 5.500M16.800 1.800v4.400h-4.400" />
    </>,
    <>
      <path d="M3 12h6v9H3Z" fill="#8a90a0" />
      <path d="M15.500 9.500h6V21h-6Z" fill="#f0b93a" />
    </>,
  ),
  /** What a god lends goes around from hand to hand. */
  cycle: icon(
    <>
      <path d="M12 8l3.200 4-3.200 4-3.200-4Z" />
      <path d="M4 10.500A8.300 8.300 0 0 1 18.800 7.200M19.500 3v4.400h-4.400M20 13.500A8.300 8.300 0 0 1 5.200 16.800M4.500 21v-4.400h4.400" />
    </>,
    <path d="M12 8l3.200 4-3.200 4-3.200-4Z" fill="#f0b93a" />,
  ),
  /** Out through the gate of the arena. */
  exit: icon(
    <>
      <path d="M3 21.500V10a6.500 6.500 0 0 1 13 0v2M3 21.500h13V19M6.500 21.500V10.500a3 3 0 0 1 6 0v1.500" />
      <path d="M9.500 15.500H21.500M18 12l3.500 3.500L18 19" />
    </>,
    <>
      <path d="M3 21.500V10a6.500 6.500 0 0 1 13 0v11.500Z" fill="#c9835a" />
      <path d="M6.500 21.500V10.500a3 3 0 0 1 6 0v11Z" fill="#ffd9a0" />
    </>,
  ),
  /** Around the tower. */
  around: icon(
    <path d="M9 3.500h6V17H9ZM9 8h6M9 12.500h6M6.500 11.500C3.800 12.300 2 13.700 2 15.300c0 2.800 4.500 5 10 5s10-2.200 10-5c0-1.600-1.800-3-4.500-3.800M19.800 14.300l-2.500-2.900 3.600-1.200" />,
    <path d="M9 3.500h6V17H9Z" fill="#b57f4a" />,
  ),
  closer: icon(
    <path d="M10 3a7 7 0 1 0 .01 0ZM15 15l6.500 6.500M10 7v6M7 10h6" />,
    <path d="M10 3a7 7 0 1 0 .01 0Z" fill="#a9d3ea" />,
  ),
  /** High up it leans, and at the foot it stands. */
  topple: icon(
    <path d="M5 16h9v5.500H5ZM5.500 10.500l8.900.8-.4 4.700M5.500 10.500 5 16M9.300 3.500l8.200 3.400-2.100 5-8.200-3.400ZM18.500 12.500c1.500 1.300 2.200 3 2.200 5M18.700 15.700l2 2 1.600-2.300" />,
    <>
      <path d="M5 16h9v5.500H5Z" fill="#e6e0d3" />
      <path d="M5.500 10.500l8.900.8-.4 4.700H5Z" fill="#b57f4a" />
      <path d="M9.300 3.500l8.200 3.400-2.100 5-8.200-3.400Z" fill="#f0b93a" />
    </>,
  ),
  /** One draw of a bow. */
  volley: icon(
    <path d="M3 12H20M15.500 7.500 20 12l-4.500 4.500M7.500 12 4 8.500M7.500 12 4 15.500M11 12 7.500 8.500M11 12 7.500 15.500" />,
  ),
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

const FLAKE =
  'M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17M9.500 3.500 12 6l2.500-2.500M9.500 20.500 12 18l2.500 2.500M3 10.500l3.300-.9-.9-3.300M21 13.500l-3.300.9.9 3.300M21 10.500l-3.300-.9.9-3.300M3 13.500l3.300.9-.9 3.300';

/** What each god lends, as it is held. */
export const POWER_ICONS = {
  bolt: icon(
    <path d="M13.500 2 5 13.500h6L9.500 22 19 9.500h-6.500Z" />,
    <path d="M13.500 2 5 13.500h6L9.500 22 19 9.500h-6.500Z" fill="#ffd54a" />,
  ),
  /** Drawn, with the arrow on the string. */
  arrows: icon(
    <path d="M8 2.500c7 2 10.500 5.500 10.500 9.500S15 19.500 8 21.500M8 2.500 3.500 12 8 21.500M3.500 12H22M19 9.200 22 12l-3 2.800" />,
    <>
      <path
        d="M8 2.500c7 2 10.500 5.500 10.500 9.500S15 19.500 8 21.500L10 18.500c4-1.700 6-3.700 6-6.500S14 7.200 10 5.500Z"
        fill="#f0c648"
      />
      <path d="M19 9.200 22 12l-3 2.800Z" fill="#ff9a3a" />
    </>,
  ),
  quake: icon(
    <path d="M12 22V3M5 4.500V9c0 4 3 5 7 5s7-1 7-5V4.500M3.500 7 5 4.500 6.500 7M17.500 7 19 4.500 20.500 7M10.300 5.300 12 2.700l1.700 2.600M9 18h6" />,
    <path
      d="M2 17c2.500-2 4.500-2 6.700 0s4.400 2 6.600 0 4.200-2 6.700 0v4.500H2Z"
      fill="#4fb4e8"
    />,
  ),
  /** The staff with two points, and the dark between them. */
  abyss: icon(
    <>
      <path d="M12 22v-7M9 18.500h6M5.500 3v5.500C5.500 13 8 15 12 15s6.500-2 6.500-6.500V3M3.800 5.500 5.500 3l1.700 2.500M16.800 5.500 18.500 3l1.700 2.500" />
      <circle cx="12" cy="8" r="3" />
    </>,
    <circle cx="12" cy="8" r="3" fill="#a06bff" />,
  ),
  /** The full moon with an arrow behind it: feathers at one end, the point at the other. */
  moon: icon(
    <>
      <circle cx="12" cy="12" r="6.300" />
      <path d="M7.500 16.500 3.800 20.200M16.500 7.500 18.400 5.600M22.500 1.500 20.600 7.200 16.800 3.400Z" />
      <path d="M6.300 17.700H3.200L1 19.900H4.100ZM6.300 17.700V20.800L4.100 23V19.900Z" />
      <path
        d="M10.300 8.700a1.300 1.300 0 1 0 .01 0ZM14 11.700a1.800 1.800 0 1 0 .01 0ZM9.700 13.700a.9.900 0 1 0 .01 0Z"
        strokeWidth={1.2}
      />
    </>,
    <>
      <circle cx="12" cy="12" r="6.300" fill="#c9d3ff" />
      <path d="M22.500 1.500 20.600 7.200 16.800 3.400Z" fill="#e6ecff" />
      <path d="M6.300 17.700H3.200L1 19.900H4.100V23L6.300 20.800Z" fill="#6f86e0" />
    </>,
  ),
  spear: icon(
    <path d="M3 21 14.500 9.500M13 7.500 21.500 2.500 16.500 11ZM13 7.500l3.500 3.500M5.500 16.200l2.300 2.300" />,
    <path d="M13 7.500 21.500 2.500 16.500 11Z" fill="#f0c648" />,
  ),
  feathers: icon(
    <>
      <path d="M12 2C7.500 5 6 9 7.500 12.500c1.500 3 7.500 3 9 0C18 9 16.500 5 12 2ZM12 14.700V22M12 19l-3-2M12 19l3-2" />
      <circle cx="12" cy="9.700" r="2" />
    </>,
    <>
      <path
        d="M12 2C7.500 5 6 9 7.500 12.500c1.500 3 7.500 3 9 0C18 9 16.500 5 12 2Z"
        fill="#45b995"
      />
      <circle cx="12" cy="9.700" r="2" fill="#6f8fff" />
    </>,
  ),
  ember: icon(
    <>
      <path d="M12 2c4.500 4 6 7 4.800 10.500-.8 2.300-2.600 3.500-4.800 3.500s-4-1.200-4.800-3.500C6.300 9.800 7.500 8 9 6.500c.3 1.500.8 2.300 1.600 2.700C10.200 6.700 10.700 4.200 12 2Z" />
      <path d="M3.500 17.500h17M5.500 17.500c.4 2.300 2 4 4 4h5c2 0 3.600-1.700 4-4" />
    </>,
    <>
      <path
        d="M12 2c4.500 4 6 7 4.800 10.500-.8 2.300-2.600 3.500-4.800 3.500s-4-1.200-4.800-3.500C6.300 9.800 7.500 8 9 6.500c.3 1.500.8 2.300 1.600 2.700C10.200 6.700 10.700 4.200 12 2Z"
        fill="#ff8a2a"
      />
      <path d="M5.500 17.500c.4 2.300 2 4 4 4h5c2 0 3.600-1.700 4-4Z" fill="#c98a4a" />
    </>,
  ),
  winter: icon(
    <path d={FLAKE} />,
    <circle cx="12" cy="12" r="11.500" fill="#2f7fc0" />,
    <path d={FLAKE} stroke="#f0faff" />,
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
