import type { ReactNode } from 'react';
import { icon, type IconProps } from '@colosseum/ui/icons/icons';

/** The five goods, as they appear on a card. */
export const GOOD_ICONS = {
  wood: icon(
    <>
      <path d="M5.5 14.5 16 4l4.5 4.5L10 19" />
      <ellipse cx="7.75" cy="16.75" rx="3.2" ry="3.2" />
      <circle cx="7.75" cy="16.75" r="1" />
      <path d="M12 12.5l2.5-2.5M16 11.5l1.5-1.5" />
    </>,
  ),
  stone: icon(<path d="M3 19V12h8v7ZM13 19V9h8v10ZM6 12V5h9v4M3 19h18" />),
  /** A ball of it, with the end of the thread hanging loose. */
  wool: icon(
    <>
      <circle cx="11" cy="11" r="8" />
      <path d="M5.300 5.500C9 6 14.500 10.500 16.500 16.800M9.500 3.200C13.500 4.500 17.500 8 18.800 12.300M3.200 9.500C7 10 11.500 13.700 13 18.700M5 16.200C7 12.500 13 6.300 17 5.800" />
      <path d="M13 18.700C16 21.500 18 18.500 21 20.500" />
    </>,
  ),
  food: icon(
    <>
      <path d="M12 21V8" />
      <path d="M12 8c-1.8-1.5-1.8-3.5 0-5 1.8 1.5 1.8 3.5 0 5ZM12 12.5c-2.5.2-4-1-4.3-3.5 2.5-.2 4 1 4.3 3.5ZM12 12.5c2.5.2 4-1 4.3-3.5-2.5-.2-4 1-4.3 3.5ZM12 17c-2.5.2-4-1-4.3-3.5 2.5-.2 4 1 4.3 3.5ZM12 17c2.5.2 4-1 4.3-3.5-2.5-.2-4 1-4.3 3.5Z" />
    </>,
  ),
  /** A drachma, with the helmeted head of Athena stamped on it. */
  gold: icon(
    <>
      <circle cx="12" cy="12" r="9.500" />
      <path
        d="M8.500 18.500V15C6.800 13.500 6.300 11 7.200 8.800 8.300 6.200 11 5 13.500 5.800 15.300 6.400 16.300 8 16.300 9.800H14L17 13.300H15.800V15.200C15.800 16.200 15 16.500 13.500 16.300V18.500Z"
        fill="currentColor"
        strokeWidth="0.500"
      />
      <path d="M5.300 11.500C4.800 7.500 7.500 4.300 12 4" strokeWidth="1.300" />
    </>,
  ),
};

/** What can be paid for. */
export const PIECE_ICONS = {
  road: icon(<path d="M8.5 21 10.5 3M15.5 21 13.5 3M7 21h10M9 14.5h6M9.8 8.5h4.4" />),
  town: icon(<path d="M4 20V11l8-6 8 6v9ZM10 20v-5h4v5M2.5 12 12 5l9.5 7" />),
  city: icon(
    <path d="M3 20V9h3v2h2V9h3v2h2V9h3v2h2V9h3v11ZM10 20v-4a2 2 0 0 1 4 0v4M12 9V3l4 1.5L12 6" />,
  ),
  arms: icon(
    <>
      <circle cx="10" cy="13" r="6.5" />
      <circle cx="10" cy="13" r="2" />
      <path d="M20 21V6M20 6l-1.5-1L20 2l1.5 3Z" />
    </>,
  ),
};

/** One to stand on the land, or to be kept for later. */
export const HopliteIcon = icon(
  <>
    <path d="M7.500 9.500C7.500 5.800 9 4 11.500 4S15.500 5.800 15.500 9.500M6.500 4.500C8 2 14 1.500 16 5" />
    <circle cx="10.500" cy="14.500" r="5" />
    <path d="M8.500 19 7.500 22M13 19l1 3M19 22V5M19 5l-1.300-.8L19 1.500l1.300 2.700Z" />
  </>,
);

/** Cards in someone's hand, of which only the backs are seen. */
export const CardsIcon = icon(
  <path d="M9 7.500h9.500a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V8.500a1 1 0 0 1 1-1ZM5 17.500 3.500 5.300a1 1 0 0 1 .9-1.100L14 3M13.800 11.500l2.200 2.800-2.200 2.800-2.200-2.800Z" />,
);

/** The favor of each god. */
export const GOD_ICONS = {
  zeus: icon(<path d="M13.500 2 5 13.500h6L9.500 22 19 9.500h-6.500Z" />),
  /** The eye in a peacock's feather. */
  hera: icon(
    <>
      <path d="M12 2C7.500 5 6 9 7.500 12.500c1.500 3 7.500 3 9 0C18 9 16.500 5 12 2ZM12 14.700V22M12 19l-3-2M12 19l3-2" />
      <circle cx="12" cy="9.700" r="2" />
    </>,
  ),
  poseidon: icon(
    <path d="M12 22V3M5 4.500V9c0 4 3 5 7 5s7-1 7-5V4.500M3.500 7 5 4.500 6.500 7M17.500 7 19 4.500 20.500 7M10.300 5.300 12 2.700l1.700 2.600M9 18h6" />,
  ),
  /** The wheat she gave, which is what the food of her farms looks like everywhere else. */
  demeter: GOOD_ICONS.food,
  /** Her owl. */
  athena: icon(
    <>
      <path d="M5 3.500 8 6h8l3-2.500V13c0 5-3 8-7 8s-7-3-7-8ZM11 14l1 2 1-2Z" />
      <circle cx="9" cy="10.500" r="2" />
      <circle cx="15" cy="10.500" r="2" />
    </>,
  ),
  apollo: icon(
    <path d="M6 3C3 8 5 14 8.500 17.500h7C19 14 21 8 18 3M5 7h14M9.700 7v10.500M12 7v10.500M14.300 7v10.500M8.500 17.500 7.500 21h9l-1-3.500" />,
  ),
  /** Her bow, with an arrow on its way. */
  artemis: icon(
    <path d="M7.500 3C15.500 2 22 8.500 21 16.500L7.500 3M3 21 21.500 2.500M21.500 2.500h-4.500M21.500 2.500V7M5.500 18.500H2.500M5.500 18.500v3M8 16H5M8 16v3" />,
  ),
  /** A sword that has been used. */
  ares: icon(
    <>
      <path d="M12 1.500V6M10.500 1.500h3M6.500 6h11M9.500 6v10.500L12 20l2.500-3.500V6" />
      <path
        d="M9.500 11.500c1.700 1.500 3.300-1.300 5 .200v4.800L12 20l-2.500-3.500ZM18.500 13c1.300 1.900 2 3 2 4.100a2 2 0 0 1-4 0c0-1.100.700-2.200 2-4.100ZM5.500 16.500c1 1.500 1.500 2.300 1.500 3.100a1.500 1.500 0 0 1-3 0c0-.800.500-1.600 1.500-3.100Z"
        fill="currentColor"
        strokeWidth="0.800"
      />
    </>,
  ),
  aphrodite: icon(
    <path d="M12 20.500C5 15.500 2.800 12 2.800 8.500 2.800 5.700 4.800 3.800 7.300 3.800 9.300 3.800 11 5 12 7c1-2 2.700-3.200 4.700-3.200 2.500 0 4.500 1.900 4.500 4.700 0 3.500-2.200 7-9.200 12Z" />,
  ),
  /** His anvil. */
  hephaestus: icon(
    <path d="M7.500 6H21v3c-3.500 0-5.500 1.500-6 4.500l2.500 3V20h-11v-3.500l2.500-3C8.500 12 7.500 11 6 10.500 3.500 10 2.500 8.500 2 7h5.500ZM7.500 6v4.700" />,
  ),
  /** His winged staff, with two snakes around it. */
  hermes: icon(
    <>
      <circle cx="12" cy="3" r="1.500" />
      <path d="M12 4.500V22M12 7C9.500 4.500 5.500 4 1.500 4.500 2.500 7 4 8 5.500 8.200 6.500 9.800 9.500 9.800 12 8.500M12 7c2.500-2.500 6.500-3 10.500-2.500C21.500 7 20 8 18.500 8.200 17.500 9.800 14.500 9.800 12 8.500" />
      <path d="M8.500 11.500C8.500 14 15.500 14 15.500 16.500 15.500 18.500 9.500 18.500 9.500 21M15.500 11.500C15.500 14 8.500 14 8.500 16.500 8.500 18.500 14.500 18.500 14.500 21" />
    </>,
  ),
  dionysus: icon(
    <>
      <circle cx="7.800" cy="10" r="2.100" />
      <circle cx="12" cy="10" r="2.100" />
      <circle cx="16.200" cy="10" r="2.100" />
      <circle cx="9.900" cy="13.700" r="2.100" />
      <circle cx="14.100" cy="13.700" r="2.100" />
      <circle cx="12" cy="17.400" r="2.100" />
      <path d="M12 7.900V3.500c2-1.500 5-1 6 1-2 2-4.500 1.500-6 .5" />
    </>,
  ),
};

/** What the rules are about. */
export const RULE_ICONS = {
  market: icon(
    <path d="M3.500 9l2-5h13l2 5M3.500 9c0 2.500 4.200 2.500 4.200 0 0 2.500 4.300 2.500 4.300 0 0 2.500 4.300 2.500 4.300 0 0 2.500 4.200 2.500 4.200 0M5 11v9.500h14V11M9.500 20.500v-5h5v5" />,
  ),
  /** The sand of one turn. */
  hourglass: icon(
    <path d="M6 3h12M6 21h12M7.500 3c0 5 3 6.500 3 9s-3 4-3 9M16.500 3c0 5-3 6.500-3 9s3 4 3 9M10 18.500l2-2 2 2" />,
  ),
  lake: icon(
    <path d="M12 2.500 20.200 7.200v9.600L12 21.500 3.800 16.800V7.200ZM7 10c1.700-1.500 3.300-1.500 5 0s3.300 1.500 5 0M7 14.500c1.700-1.500 3.300-1.500 5 0s3.300 1.500 5 0" />,
  ),
  dice: icon(
    <>
      <path d="M3.500 10.500 11 7l5 5.500-7.500 4.500ZM3.500 10.500 4.500 16l4 4.500M8.500 17v3.500l7-4 .5-4" />
      <path d="M14 6.500l3-3 4 2.500-.5 4.500-3.500 1M9 11.500h.01M12 12.500h.01M6 15.500h.01" />
    </>,
  ),
  tile: icon(
    <path d="M12 2.500 20.200 7.200V16.800L12 21.500 3.800 16.800V7.200ZM3.800 7.200 12 12l8.200-4.800M12 12v9.500" />,
  ),
  walls: icon(<path d="M4 20c0-9 3-15 8-15s8 6 8 15M8 20c0-6 1.500-10 4-10s4 4 4 10M3 20h18" />),
  field: icon(
    <path d="M3 19c3-4 6-4 9 0 3-4 6-4 9 0M6 13V5M12 13V4M18 13V5M4 7l2 2 2-2M10 6l2 2 2-2M16 7l2 2 2-2" />,
  ),
  estate: icon(<path d="M5 20V9l7-5 7 5v11ZM9 20v-6h6v6M12 9v.01M3 20h18" />),
  temple: icon(
    <path d="M3 9.500 12 4l9 5.500ZM5 9.500V18M9.700 9.500V18M14.300 9.500V18M19 9.500V18M3 18h18v2.500H3Z" />,
  ),
  scales: icon(
    <path d="M12 3v17M8 20.500h8M4 6.500h16M4 6.500 1.800 13h4.400ZM20 6.500 17.800 13h4.400ZM1.800 13c0 2.500 4.400 2.500 4.400 0M17.800 13c0 2.500 4.400 2.500 4.400 0" />,
  ),
  helmet: icon(
    <path
      fill="currentColor"
      strokeWidth={0.5}
      d="M12 1.500C6.500 1.500 3.300 4.800 3 9.500H5.200C5.600 6.200 8.200 4.200 12 4.200S18.400 6.200 18.800 9.500H21C20.700 4.800 17.500 1.500 12 1.500ZM12 5.800C8.300 5.800 6 8.200 6 11.700V17.700L10.200 22V15.300H8.300L7.500 12.400 11 13V17.200H13V13L16.500 12.400 15.700 15.300H13.800V22L18 17.700V11.700C18 8.200 15.700 5.800 12 5.800Z"
    />,
  ),
  swords: icon(
    <path d="M4 3l12 13M20 3 8 16M13.500 17.500l4-3.500M10.500 17.500l-4-3.500M16.500 16.500 20 20.500M7.500 16.500 4 20.500" />,
  ),
  wounds: icon(
    <path d="M12 20.500C5 15.500 3 12 3 8.500 3 5.500 5 4 7.300 4 9.500 4 11 5.200 12 7c1-1.800 2.500-3 4.700-3C19 4 21 5.500 21 8.500c0 3.500-2 7-9 12ZM12.500 9l-2 3h3l-2 3" />,
  ),
  /** A horse, which is how an army travels. */
  march: icon(
    <>
      <path d="M7 21c0-5 4-6.500 4-10-2 1.500-3.500 2-5 2.500-1.500.500-3-1-2.500-2.500L6.500 5.500 11 3.500V1.500l2.500 1.700C18.500 4.500 20.500 9 20 21Z" />
      <path d="M8.700 7.500h.01M14 6.500c2 2.500 3 6 3 11" />
    </>,
  ),
  /** More of them each time. */
  ramp: icon(
    <path d="M4.500 21v-6M4.500 15 3 13l1.500-3L6 13ZM12 21V11M12 11l-1.700-2.300L12 5l1.700 3.700ZM19.500 21V7M19.500 7l-1.800-2.500L19.500 1l1.800 3.500Z" />,
  ),
  /** A branch of olive. */
  truce: icon(
    <>
      <path d="M4 21.500C9 18 14 12.500 17 6.500" />
      <path
        d="M17 7.500C15.300 5.500 16 3 19.500 1.500 21 5 20 7.300 17 7.500ZM13 12.500C10 12 8.500 9.500 9.500 6 12.800 7 14 9.500 13 12.500ZM14.300 11.500C15 8.800 17.500 8 21 9.500 19.500 12.500 17 13.500 14.300 11.500ZM8.500 17.500C5.500 17.500 3.500 15.300 3.500 12 7 12 9 14.300 8.500 17.500ZM10 16.500C11 14 13.500 13.500 17 15.500 15 18.300 12.500 18.800 10 16.500Z"
        fill="currentColor"
        strokeWidth="0.500"
      />
    </>,
  ),
  ship: icon(
    <path d="M3 14.500h18c-1 4-3 5.500-5 5.500H8c-2 0-4-1.500-5-5.500ZM12 14.500V3M12 4c4 1 6 4 6 8h-6M12 5c-3 1-4.500 4-4.500 7H12" />,
  ),
  flag: icon(<path d="M6 21.500V3M6 4c4-2 7 2 12 0v9c-5 2-8-2-12 0" />),
};

/** Each patron's sign, so that nobody is told apart by color alone. Drawn around 0,0. */
const SIGNS = {
  // Hestia's hearth.
  hestia: (
    <path
      fillRule="evenodd"
      d="M.5-11.500C1-7 7-4.500 7 1 7 4.500 4 6.500 0 6.500S-7 4.500-7 1C-7-2-5-3.500-4.200-5.500-3-4.500-2.500-3.500-2.200-2.200-.5-4.500-.5-8 .5-11.500ZM.2-1.500C-.5.5-2.600 1.200-2.600 3 -2.600 4.300-1.500 5 0 5S2.600 4.300 2.600 3C2.600 1.200.8.5.2-1.500ZM-9 8H9V11H-9Z"
    />
  ),
  // Selene's moon.
  selene: <path d="M4.500-10.300A10.800 10.800 0 1 0 9.800 5.500 9 9 0 0 1 4.500-10.300Z" />,
  // The sun of Helios.
  helios: (
    <path d="M0-11 2.5-6 7.8-7.8 6-2.5 11 0 6 2.5 7.8 7.8 2.5 6 0 11-2.5 6-7.8 7.8-6 2.5-11 0-6-2.5-7.8-7.8-2.5-6Z" />
  ),
  // The two-pronged staff of Hades.
  hades: (
    <path d="M-1.500 11.500V2C-5.500 1.500-8-1.500-8-6V-8L-9.500-7.500-6.500-11.500-3.500-7.500-5-8V-6C-5-3-3-1 0-1S5-3 5-6V-8L3.500-7.500 6.500-11.500 9.500-7.500 8-8V-6C8-1.500 5.500 1.500 1.500 2V11.500Z" />
  ),
  // A wing of Nike.
  nike: (
    <path d="M-10 7C-10-3-4-9 10.500-10.500 9.500-7.500 7.500-5.800 5-5L8.800-4.500C7.500-2 5.300-.6 2.800-.2L6 .8C4.300 3 2.200 3.800-.2 3.800L2 5.300C-.5 7.300-3 7.600-5 7L-7.500 10.500Z" />
  ),
  // The pipes of Pan.
  pan: (
    <path d="M-10-9H-6.800V-5.500H-5.900V-9H-2.700V-5.500H-1.800V-9H1.400V-5.500H2.300V-9H5.500V-5.500H6.400V-9H9.600V0H6.400V-2.500H5.500V3H2.300V-2.500H1.400V5.500H-1.800V-2.500H-2.700V8H-5.900V-2.500H-6.800V10.500H-10Z" />
  ),
  // The blossom that Persephone was picking when the ground opened.
  persephone: (
    <path
      fillRule="evenodd"
      d="M0-3.500C-3.500-6-3-10.500 0-11.500 3-10.500 3.500-6 0-3.500ZM3.300-1.100C4.600-5.200 9-6 10.900-3.600 10.900-.4 6.700 1.600 3.300-1.100ZM2.100 2.800C6.400 2.800 8.600 6.700 6.800 9.300 3.700 10.300.5 7.100 2.100 2.800ZM-2.100 2.800C-.5 7.100-3.700 10.300-6.800 9.300-8.600 6.700-6.400 2.800-2.100 2.800ZM-3.300-1.100C-6.700 1.600-10.900-.4-10.900-3.600-9-6-4.600-5.200-3.300-1.100ZM0-2A2 2 0 1 0 0 2 2 2 0 0 0 0-2Z"
    />
  ),
  // The key of Hecate, who stands at every gate.
  hecate: (
    <path
      fillRule="evenodd"
      d="M0-11.500A5.300 5.300 0 0 1 1.600-1.100V4H5.500V6.500H1.600V8.500H6.500V11.500H-1.600V-1.100A5.300 5.300 0 0 1 0-11.500ZM0-8.700A2.500 2.500 0 1 0 0-3.700 2.500 2.500 0 0 0 0-8.700Z"
    />
  ),
  // The wheel of Tyche, which is luck.
  tyche: (
    <path
      fillRule="evenodd"
      d="M0-11A11 11 0 1 0 0 11 11 11 0 0 0 0-11ZM-1.300-8.200V-3.200L-4.900-6.700A8.300 8.300 0 0 1-1.300-8.200ZM1.300-8.200A8.300 8.300 0 0 1 4.900-6.700L1.300-3.200ZM6.700-4.900A8.300 8.300 0 0 1 8.200-1.300H3.200ZM8.200 1.300A8.300 8.300 0 0 1 6.700 4.900L3.200 1.300ZM4.900 6.700A8.300 8.300 0 0 1 1.300 8.200V3.200ZM-1.300 8.200A8.300 8.300 0 0 1-4.900 6.700L-1.300 3.200ZM-6.700 4.900A8.300 8.300 0 0 1-8.200 1.300H-3.200ZM-8.200-1.300A8.300 8.300 0 0 1-6.700-4.900L-3.200-1.300Z"
    />
  ),
  // The rainbow of Iris.
  iris: (
    <path d="M-11.500 7.500A11.500 11.500 0 0 1 11.500 7.500H8.500A8.500 8.500 0 0 0-8.500 7.500ZM-6.700 7.500A6.700 6.700 0 0 1 6.700 7.500H3.900A3.900 3.900 0 0 0-3.900 7.500Z" />
  ),
  // The wolf of the Grey, who are nobody's.
  grey: (
    <path
      fillRule="evenodd"
      d="M-9.500-10.500-4.500-6H4.500L9.500-10.500 9 1 3.500 10H-3.500L-9 1ZM-6-2-1.800.6-5 1.600ZM6-2 1.800.6 5 1.600ZM-1.800 5.800H1.800L0 8Z"
    />
  ),
} as const satisfies Record<string, ReactNode>;
export type SignOf = keyof typeof SIGNS;
export function Sign({ of, scale = 1 }: { of: SignOf; scale?: number }) {
  return (
    <g transform={`scale(${scale})`} fill="currentColor">
      {SIGNS[of]}
    </g>
  );
}
export function SignIcon({ of, size = 24 }: IconProps & { of: SignOf }) {
  return (
    <svg width={size} height={size} viewBox="-13 -13 26 26" aria-hidden="true" focusable="false">
      <Sign of={of} />
    </svg>
  );
}

const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
};
/** One face of a die that is drawn by whoever uses it. */
export function DiePips({ value }: { value: number }) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" focusable="false">
      {PIPS[value]?.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={18 + x * 9} cy={18 + y * 9} r="3.4" />
      ))}
    </svg>
  );
}
/** A die, seen from above. */
export function DieIcon({ value, size = 36 }: IconProps & { value: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" focusable="false">
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="7"
        fill="#f6efdf"
        stroke="#1d1a14"
        strokeWidth="2"
      />
      {PIPS[value]?.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={18 + x * 8.5} cy={18 + y * 8.5} r="3.2" fill="#1d1a14" />
      ))}
    </svg>
  );
}
