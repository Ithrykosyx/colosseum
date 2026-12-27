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
    <>
      <path d="M5.500 14.500 16 4l4.500 4.500L10 19Z" fill="#b9824a" />
      <circle cx="7.75" cy="16.75" r="3.2" fill="#f3d6a3" />
    </>,
  ),
  stone: icon(
    <path d="M3 19V12h8v7ZM13 19V9h8v10ZM6 12V5h9v4M3 19h18" />,
    <>
      <path d="M3 19V12h8v7Z" fill="#b4b9c1" />
      <path d="M13 19V9h8v10Z" fill="#8d939c" />
      <path d="M6 12V5h9v4h-2v3Z" fill="#dde0e5" />
    </>,
  ),
  /** A ball of it, with the end of the thread hanging loose. */
  wool: icon(
    <>
      <circle cx="11" cy="11" r="8" />
      <path d="M5.300 5.500C9 6 14.500 10.500 16.500 16.800M9.500 3.200C13.500 4.500 17.500 8 18.800 12.300M3.200 9.500C7 10 11.500 13.700 13 18.700M5 16.200C7 12.500 13 6.300 17 5.800" />
      <path d="M13 18.700C16 21.500 18 18.500 21 20.500" />
    </>,
    <>
      <circle cx="11" cy="11" r="8" fill="#ddd0b4" />
      <circle cx="10" cy="10" r="6.4" fill="#fffdf6" />
    </>,
  ),
  food: icon(
    <>
      <path d="M12 21V8" />
      <path d="M12 8c-1.8-1.5-1.8-3.5 0-5 1.8 1.5 1.8 3.5 0 5ZM12 12.5c-2.5.2-4-1-4.3-3.5 2.5-.2 4 1 4.3 3.5ZM12 12.5c2.5.2 4-1 4.3-3.5-2.5-.2-4 1-4.3 3.5ZM12 17c-2.5.2-4-1-4.3-3.5 2.5-.2 4 1 4.3 3.5ZM12 17c2.5.2 4-1 4.3-3.5-2.5-.2-4 1-4.3 3.5Z" />
    </>,
    null,
    <>
      <path
        stroke="none"
        d="M12 8c-1.8-1.500-1.8-3.500 0-5 1.8 1.500 1.8 3.500 0 5ZM12 12.500c-2.500.2-4-1-4.300-3.500 2.500-.2 4 1 4.300 3.500ZM12 12.500c2.500.2 4-1 4.300-3.500-2.500-.2-4 1-4.300 3.500ZM12 17c-2.500.2-4-1-4.300-3.500 2.500-.2 4 1 4.300 3.500ZM12 17c2.500.2 4-1 4.300-3.500-2.500-.2-4 1-4.300 3.500Z"
        fill="#edbb3c"
      />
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
    <>
      <circle cx="12" cy="12" r="9.5" fill="#f0c648" />
    </>,
  ),
};

/** Where the goods come from. */
export const LAND_ICONS = {
  forest: icon(
    <>
      <path d="M18 7.500c2.200 0 3.600 2.200 3.600 4.900s-1.400 4.600-3.600 4.600-3.600-1.900-3.600-4.600 1.400-4.900 3.600-4.900ZM18 12v9" />
      <path d="M8.500 2.500 4.500 9h1.800L2.500 17h12l-3.800-8h1.800ZM8.500 17v4M2 21h20" />
    </>,
    <>
      <path
        d="M18 7.500c2.200 0 3.600 2.200 3.600 4.900s-1.400 4.600-3.600 4.600-3.600-1.900-3.600-4.600 1.400-4.900 3.600-4.900Z"
        fill="#8fce8c"
      />
      <path d="M8.500 2.500 4.500 9h1.800L2.500 17h12l-3.800-8h1.800Z" fill="#4c8a55" />
    </>,
  ),
  quarry: icon(
    <>
      <path d="M2 20.500 4.500 12l5-3 4.500 3.500 1.500 8ZM4.500 12l4.500 2.500 5-2M9 14.500l-.500 6M2 20.500h20" />
      <path d="M15.500 18.500 19.500 6M14.500 4c3.500-1 6.500.500 8 4.500-2.300-2.300-5-3.500-8-4.500Z" />
    </>,
    <>
      <path d="M4.500 12l5-3 4.500 3.500-5 2Z" fill="#dde0e5" />
      <path d="M2 20.500 4.500 12 9 14.500l-.500 6Z" fill="#b4b9c1" />
      <path d="M9 14.500l5-2 1.500 8h-7Z" fill="#8d939c" />
      <path d="M14.500 4c3.500-1 6.500.500 8 4.500-2.300-2.300-5-3.500-8-4.500Z" fill="#d09a4a" />
    </>,
  ),
  /** A sheep, with grass to stand on. */
  pasture: icon(
    <>
      <path d="M7 16a3.300 3.300 0 0 1-2-6 3.400 3.400 0 0 1 4.500-4 3.700 3.700 0 0 1 6 1.500 3 3 0 0 1 1.500 2.500M16.500 14a3 3 0 0 1-2.500 2H7" />
      <path d="M16 9.500c2-.500 4 .200 5.500 2.500-.500 2-2.500 3-4.500 2-1.300-.800-1.600-2.500-1-4.500ZM8 16v3.500M13.500 16v3.500M2 21c1.500-2 3-2 5 0 2-2 3.500-2 5 0 1.500-2 3-2 5 0 2-2 3.500-2 5 0" />
    </>,
    <>
      <path
        d="M2 21c1.500-2 3-2 5 0 2-2 3.500-2 5 0 1.500-2 3-2 5 0 2-2 3.500-2 5 0v1.500H2Z"
        fill="#8cb84f"
      />
      <path
        d="M7 16a3.300 3.300 0 0 1-2-6 3.400 3.400 0 0 1 4.500-4 3.700 3.700 0 0 1 6 1.500c1.500 1 2 3 1.500 5.500a3 3 0 0 1-3 3Z"
        fill="#fffdf6"
      />
      <path
        d="M16 9.500c2-.500 4 .200 5.500 2.500-.500 2-2.500 3-4.500 2-1.300-.800-1.600-2.500-1-4.500Z"
        fill="#8b8570"
      />
    </>,
  ),
  /** Furrows, with the sun coming up behind them. */
  farm: icon(
    <>
      <path d="M2 20.500V14.500c6-4 14-4 20 0v6ZM12 11.500v9M7.800 12.300 5.500 20.500M16.200 12.300l2.300 8.200" />
      <path d="M8 11.700a4 4 0 0 1 8 0M12 2.500v2M5.500 5.500 7 7M18.500 5.500 17 7" />
    </>,
    <>
      <path d="M8 12a4 4 0 0 1 8 0Z" fill="#f6a53c" />
      <path d="M2 20.500V14.500c6-4 14-4 20 0v6Z" fill="#e3c062" />
    </>,
  ),
};

/** What can be paid for. */
export const PIECE_ICONS = {
  road: icon(
    <path d="M8.5 21 10.5 3M15.5 21 13.5 3M7 21h10M9 14.5h6M9.8 8.5h4.4" />,
    <>
      <path d="M8.500 21 10.500 3h3l2 18Z" fill="#e9c98a" />
    </>,
  ),
  town: icon(
    <path d="M4 20V11l8-6 8 6v9ZM10 20v-5h4v5M2.5 12 12 5l9.5 7" />,
    <>
      <path d="M4 20V11h16v9Z" fill="#e9c98a" />
      <path d="M2.500 12 12 5l9.500 7Z" fill="#c8553a" />
      <path d="M10 20v-5h4v5Z" fill="#7a4a24" />
    </>,
  ),
  city: icon(
    <path d="M3 20V9h3v2h2V9h3v2h2V9h3v2h2V9h3v11ZM10 20v-4a2 2 0 0 1 4 0v4M12 9V3l4 1.5L12 6" />,
    <>
      <path d="M3 20V9h3v2h2V9h3v2h2V9h3v2h2V9h3v11Z" fill="#b4b9c1" />
      <path d="M10 20v-4a2 2 0 0 1 4 0v4Z" fill="#7a4a24" />
      <path d="M12 3l4 1.500L12 6Z" fill="#dc5a3c" />
    </>,
  ),
  arms: icon(
    <>
      <circle cx="10" cy="13" r="6.5" />
      <circle cx="10" cy="13" r="2" />
      <path d="M20 21V6M20 6l-1.5-1L20 2l1.5 3Z" />
    </>,
    <>
      <circle cx="10" cy="13" r="6.5" fill="#d09a4a" />
      <circle cx="10" cy="13" r="2" fill="#f0c648" />
      <path d="M20 6l-1.500-1L20 2l1.500 3Z" fill="#b4b9c1" />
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
  <>
    <path d="M7.500 9.500C7.500 5.800 9 4 11.500 4S15.500 5.800 15.500 9.500Z" fill="#d09a4a" />
    <path d="M6.500 4.500C8 2 14 1.500 16 5 13 3.300 9.500 3.200 6.500 4.500Z" fill="#dc5a3c" />
    <circle cx="10.5" cy="14.5" r="5" fill="#6fb4d6" />
    <path d="M19 5l-1.300-.8L19 1.500l1.300 2.700Z" fill="#b4b9c1" />
  </>,
);

/** Cards in someone's hand, of which only the backs are seen. */
export const CardsIcon = icon(
  <path d="M9 7.500h9.500a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V8.500a1 1 0 0 1 1-1ZM5 17.500 3.500 5.300a1 1 0 0 1 .9-1.100L14 3M13.800 11.500l2.200 2.800-2.200 2.800-2.200-2.800Z" />,
  <>
    <path d="M5 17.500 3.500 5.300a1 1 0 0 1 .9-1.100L14 3l.500 4.500H8v9.700Z" fill="#edbb3c" />
    <path
      d="M9 7.500h9.500a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V8.500a1 1 0 0 1 1-1Z"
      fill="#dc5a3c"
    />
    <path d="M13.800 11.500l2.200 2.800-2.200 2.800-2.200-2.800Z" fill="#f0c648" />
  </>,
);

/** The favor of each god. */
export const GOD_ICONS = {
  zeus: icon(
    <path d="M13.500 2 5 13.500h6L9.500 22 19 9.500h-6.500Z" />,
    <>
      <path d="M13.500 2 5 13.500h6L9.500 22 19 9.500h-6.500Z" fill="#f0c648" />
    </>,
  ),
  /** The eye in a peacock's feather. */
  hera: icon(
    <>
      <path d="M12 2C7.500 5 6 9 7.500 12.500c1.500 3 7.500 3 9 0C18 9 16.500 5 12 2ZM12 14.700V22M12 19l-3-2M12 19l3-2" />
      <circle cx="12" cy="9.700" r="2" />
    </>,
    <>
      <path
        d="M12 2C7.500 5 6 9 7.500 12.500c1.500 3 7.500 3 9 0C18 9 16.500 5 12 2Z"
        fill="#5fb09a"
      />
      <circle cx="12" cy="9.7" r="2" fill="#6f8fd6" />
    </>,
  ),
  poseidon: icon(
    <path d="M12 22V3M5 4.500V9c0 4 3 5 7 5s7-1 7-5V4.500M3.500 7 5 4.500 6.500 7M17.500 7 19 4.500 20.500 7M10.300 5.300 12 2.700l1.700 2.600M9 18h6" />,
    <>
      <path
        d="M2 17c2.500-2 4.500-2 6.700 0s4.400 2 6.600 0 4.200-2 6.700 0v4.500H2Z"
        fill="#6fb4d6"
      />
    </>,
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
    <>
      <path d="M5 3.500 8 6h8l3-2.500V13c0 5-3 8-7 8s-7-3-7-8Z" fill="#c99c6a" />
      <circle cx="9" cy="10.5" r="2" fill="#fff3c4" />
      <circle cx="15" cy="10.5" r="2" fill="#fff3c4" />
      <path d="M11 14l1 2 1-2Z" fill="#f0c648" />
    </>,
  ),
  apollo: icon(
    <path d="M6 3C3 8 5 14 8.500 17.500h7C19 14 21 8 18 3M5 7h14M9.700 7v10.500M12 7v10.500M14.300 7v10.500M8.500 17.500 7.500 21h9l-1-3.500" />,
    <>
      <path d="M5 7h14c-.100 4-1.500 8-3.500 10.500h-7C6.500 15 5.100 11 5 7Z" fill="#f8e3a0" />
      <path d="M8.500 17.500h7l1 3.500h-9Z" fill="#f0c648" />
    </>,
  ),
  /** Her bow, with an arrow on its way. */
  artemis: icon(
    <path d="M7.500 3C15.500 2 22 8.500 21 16.500L7.500 3M3 21 21.500 2.500M21.500 2.500h-4.500M21.500 2.500V7M5.500 18.500H2.500M5.500 18.500v3M8 16H5M8 16v3" />,
    <>
      <path d="M7.500 3C15.500 2 22 8.500 21 16.500Z" fill="#b9cfe8" />
      <path d="M17 2.500h4.500V7Z" fill="#f0c648" />
    </>,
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
    <>
      <path d="M9.500 6h5v10.500L12 20l-2.500-3.500Z" fill="#dde0e5" />
    </>,
  ),
  aphrodite: icon(
    <path d="M12 20.500C5 15.500 2.800 12 2.800 8.500 2.800 5.700 4.800 3.800 7.300 3.800 9.300 3.800 11 5 12 7c1-2 2.700-3.200 4.700-3.200 2.500 0 4.500 1.900 4.500 4.700 0 3.500-2.200 7-9.200 12Z" />,
    <>
      <path
        d="M12 20.500C5 15.500 2.800 12 2.800 8.500 2.800 5.700 4.800 3.800 7.300 3.800 9.300 3.800 11 5 12 7c1-2 2.700-3.200 4.700-3.200 2.500 0 4.500 1.900 4.500 4.700 0 3.500-2.200 7-9.200 12Z"
        fill="#eb93a4"
      />
    </>,
  ),
  /** His anvil. */
  hephaestus: icon(
    <path d="M7.500 6H21v3c-3.500 0-5.500 1.500-6 4.500l2.500 3V20h-11v-3.500l2.500-3C8.500 12 7.500 11 6 10.500 3.500 10 2.500 8.500 2 7h5.500ZM7.500 6v4.700" />,
    <>
      <path
        d="M7.500 6H21v3c-3.500 0-5.500 1.500-6 4.500l2.500 3V20h-11v-3.500l2.500-3C8.500 12 7.500 11 6 10.500 3.500 10 2.500 8.500 2 7h5.500Z"
        fill="#8d939c"
      />
    </>,
  ),
  /** His winged staff, with two snakes around it. */
  hermes: icon(
    <>
      <circle cx="12" cy="3" r="1.500" />
      <path d="M12 4.500V22M12 7C9.500 4.500 5.500 4 1.500 4.500 2.500 7 4 8 5.500 8.200 6.500 9.800 9.500 9.800 12 8.500M12 7c2.500-2.500 6.500-3 10.500-2.500C21.500 7 20 8 18.500 8.200 17.500 9.800 14.500 9.800 12 8.500" />
      <path d="M8.500 11.500C8.500 14 15.500 14 15.500 16.500 15.500 18.500 9.500 18.500 9.500 21M15.500 11.500C15.500 14 8.500 14 8.500 16.500 8.500 18.500 14.500 18.500 14.500 21" />
    </>,
    <>
      <path
        d="M12 7C9.500 4.500 5.500 4 1.500 4.500 2.500 7 4 8 5.500 8.200 6.500 9.800 9.500 9.800 12 8.500c2.500 1.300 5.500 1.300 6.500-.300C20 8 21.500 7 22.500 4.500 18.500 4 14.500 4.500 12 7Z"
        fill="#a9d3e6"
      />
      <circle cx="12" cy="3" r="1.5" fill="#f0c648" />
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
    <>
      <g fill="#a274c0">
        <circle cx="7.8" cy="10" r="2.100" />
        <circle cx="12" cy="10" r="2.100" />
        <circle cx="16.2" cy="10" r="2.100" />
        <circle cx="9.9" cy="13.7" r="2.100" />
        <circle cx="14.1" cy="13.7" r="2.100" />
        <circle cx="12" cy="17.4" r="2.100" />
      </g>
      <path d="M12 3.500c2-1.500 5-1 6 1-2 2-4.500 1.500-6 .5Z" fill="#7fae5f" />
    </>,
  ),
};

const HELMET = {
  crest:
    'M12 1.500C6.500 1.500 3.300 4.800 3 9.500H5.200C5.600 6.200 8.200 4.200 12 4.200S18.400 6.200 18.800 9.500H21C20.700 4.800 17.500 1.500 12 1.500Z',
  face: 'M12 5.800C8.300 5.800 6 8.200 6 11.700V17.700L10.200 22V15.300H8.300L7.500 12.400 11 13V17.200H13V13L16.500 12.400 15.700 15.300H13.800V22L18 17.700V11.700C18 8.200 15.700 5.800 12 5.800Z',
};
const OLIVE =
  'M17 7.500C15.300 5.500 16 3 19.500 1.500 21 5 20 7.300 17 7.500ZM13 12.500C10 12 8.500 9.500 9.500 6 12.800 7 14 9.500 13 12.500ZM14.300 11.500C15 8.800 17.500 8 21 9.500 19.500 12.500 17 13.500 14.300 11.500ZM8.500 17.500C5.500 17.500 3.500 15.300 3.500 12 7 12 9 14.300 8.500 17.500ZM10 16.500C11 14 13.500 13.500 17 15.500 15 18.300 12.500 18.800 10 16.500Z';

/** What the rules are about. */
/** A line without an end, 24 wide and around 0,0. */
export const ENDLESS =
  'M0 0C2.500-3.500 5-5 7.500-5a5 5 0 0 1 0 10C5 5 2.500 3.500 0 0S-5-5-7.500-5a5 5 0 0 0 0 10C-5 5-2.500 3.500 0 0Z';
export const RULE_ICONS = {
  /** Strength that does not run out. */
  endless: icon(
    <path d={ENDLESS} transform="translate(12 12) scale(.8)" />,
    <path d={ENDLESS} transform="translate(12 12) scale(.8)" fill="#f0c648" />,
  ),
  market: icon(
    <path d="M3.500 9l2-5h13l2 5M3.500 9c0 2.500 4.200 2.500 4.200 0 0 2.500 4.300 2.500 4.300 0 0 2.500 4.300 2.500 4.300 0 0 2.500 4.200 2.500 4.200 0M5 11v9.500h14V11M9.500 20.500v-5h5v5" />,
    <>
      <path d="M5 9h14v11.500H5Z" fill="#e9c98a" />
      <path
        d="M3.500 9l2-5h13l2 5c0 2.500-4.200 2.500-4.200 0 0 2.500-4.300 2.500-4.300 0 0 2.500-4.300 2.500-4.300 0 0 2.500-4.200 2.500-4.200 0Z"
        fill="#dc5a3c"
      />
      <path d="M9.500 20.500v-5h5v5Z" fill="#7a4a24" />
    </>,
  ),
  /** An open hand, and what it holds out. */
  propose: icon(
    <>
      <circle cx="12.500" cy="6.500" r="3.700" />
      <path d="M12.500 4.800v3.400M3 14.500h3.500L9 13.200h4.300a1.700 1.700 0 0 1 0 3.400H10M14.900 15.600l4-2.300a1.700 1.700 0 0 1 1.800 2.900L14 20.500H3" />
    </>,
    <>
      <circle cx="12.500" cy="6.500" r="3.700" fill="#f0c648" />
      <path
        d="M3 14.500h3.500L9 13.200h4.300c1.200 0 1.900 1.100 1.600 2.400l4-2.300a1.700 1.700 0 0 1 1.800 2.900L14 20.500H3Z"
        fill="#e9b48c"
      />
    </>,
  ),
  /** The sand of one turn. */
  hourglass: icon(
    <path d="M6 3h12M6 21h12M7.500 3c0 5 3 6.500 3 9s-3 4-3 9M16.500 3c0 5-3 6.500-3 9s3 4 3 9M10 18.500l2-2 2 2" />,
    <>
      <path d="M7.500 3c0 5 3 6.500 3 9s-3 4-3 9h9c0-5-3-6.500-3-9s3-4 3-9Z" fill="#cfe6ee" />
      <path
        d="M8.700 7h6.600c-.700 1.900-1.800 3-1.800 5h-3c0-2-1.100-3.100-1.800-5ZM7.700 21c.300-2.500 2-4 4.300-4.500 2.300.500 4 2 4.300 4.500Z"
        fill="#edbb3c"
      />
    </>,
  ),
  lake: icon(
    <path d="M12 2.500 20.200 7.200v9.600L12 21.500 3.800 16.800V7.200ZM7 10c1.700-1.500 3.300-1.500 5 0s3.300 1.500 5 0M7 14.500c1.700-1.500 3.300-1.500 5 0s3.300 1.500 5 0" />,
    <>
      <path d="M12 2.500 20.200 7.200v9.600L12 21.500 3.800 16.800V7.200Z" fill="#6fb4d6" />
    </>,
  ),
  /** Two of them, still tumbling. Neither covers the other, so that both are whole. */
  dice: icon(
    <>
      <g transform="translate(7.700 15.300) rotate(-9)">
        <path d="M0-7 6.100-3.500V3.500L0 7-6.100 3.500V-3.500ZM-6.100-3.500 0 0 6.100-3.500M0 0V7" />
        <path
          d="M0-3.500h.01M-4.200-.100h.01M-1.900 3.600h.01M4.500-.700h.01M3.050 1.750h.01M1.600 4.200h.01"
          strokeWidth="1.900"
        />
      </g>
      <g transform="translate(17.800 6.700) rotate(14)" strokeWidth="1.400">
        <path d="M0-5.500 4.800-2.750V2.750L0 5.500-4.800 2.750V-2.750ZM-4.800-2.750 0 0 4.800-2.750M0 0V5.500" />
        <path d="M0-2.750h.01M-2.400 1.400h.01M2.400 1.400h.01" strokeWidth="1.900" />
      </g>
    </>,
    <>
      <g transform="translate(7.700 15.300) rotate(-9)">
        <path d="M0-7.0 6.1-3.5 0 0-6.1-3.5Z" fill="#fffdf6" />
        <path d="M-6.1-3.5 0 0V7.0L-6.1 3.5Z" fill="#e9c98a" />
        <path d="M6.1-3.5 0 0V7.0L6.1 3.5Z" fill="#d09a4a" />
      </g>
      <g transform="translate(17.800 6.700) rotate(14)">
        <path d="M0-5.5 4.8-2.75 0 0-4.8-2.75Z" fill="#fffdf6" />
        <path d="M-4.8-2.75 0 0V5.5L-4.8 2.75Z" fill="#e9c98a" />
        <path d="M4.8-2.75 0 0V5.5L4.8 2.75Z" fill="#d09a4a" />
      </g>
    </>,
  ),
  /**
   * As it lies on the map: a third each of quarry, forest and pasture, with its number and the earth
   * below it. No lines part the lands, for those would make it look like a die.
   */
  tile: icon(
    <g strokeWidth="1.100">
      <path d="M2.500 6.300V17.200L12 22.700 21.500 17.200V6.300Z" fill="#7a4a24" />
      <g stroke="none">
        <path d="M12 10.600 2.500 6.300 12 1.200l9.500 5.100Z" fill="#b4b9c1" />
        <path d="M12 10.600 2.500 6.300v7.900L12 19.500Z" fill="#2f5d3a" />
        <path d="M12 10.600l9.500-4.300v7.900L12 19.500Z" fill="#a9c46c" />
        <path d="M8 7.300V5h2.700V3h3v2H16v2.300Z" fill="#5b6069" />
        <path d="M6.800 8.700 9.600 13H7.700v2.200H5.900V13H4Z" fill="#8fce8c" />
        <path
          d="M14.500 12.700a1.900 1.700 0 0 1 3-1.400 1.700 1.700 0 0 1 2.300 1.900 1.500 1.500 0 0 1-1.100 1.200v1.300h-1v-1.200h-1.200v1.200h-1v-1.300a1.900 1.700 0 0 1-1-1.700Z"
          fill="#fff"
        />
      </g>
      <path d="M2.500 6.300 12 1.200l9.500 5.100v7.900L12 19.500 2.500 14.200Z" />
      <circle cx="12" cy="10.600" r="2.200" fill="#fbf7ea" stroke="none" />
    </g>,
  ),
  walls: icon(
    <path d="M4 20c0-9 3-15 8-15s8 6 8 15M8 20c0-6 1.500-10 4-10s4 4 4 10M3 20h18" />,
    <>
      <path d="M4 20c0-9 3-15 8-15s8 6 8 15Z" fill="#b4b9c1" />
      <path d="M8 20c0-6 1.500-10 4-10s4 4 4 10Z" fill="#7fae5f" />
    </>,
  ),
  field: icon(
    <path d="M3 19c3-4 6-4 9 0 3-4 6-4 9 0M6 13V5M12 13V4M18 13V5M4 7l2 2 2-2M10 6l2 2 2-2M16 7l2 2 2-2" />,
    <path d="M3 19c3-4 6-4 9 0 3-4 6-4 9 0v2H3Z" fill="#a9c46c" />,
    <path
      d="M6 12V6M12 12V5M18 12V6M4 7l2 2 2-2M10 6l2 2 2-2M16 7l2 2 2-2"
      stroke="#edbb3c"
      strokeWidth="0.800"
    />,
  ),
  estate: icon(
    <path d="M5 20V9l7-5 7 5v11ZM9 20v-6h6v6M12 9v.01M3 20h18" />,
    <>
      <path d="M5 20V9h14v11Z" fill="#e9c98a" />
      <path d="M5 9l7-5 7 5Z" fill="#c8553a" />
      <path d="M9 20v-6h6v6Z" fill="#7a4a24" />
    </>,
  ),
  temple: icon(
    <path d="M3 9.500 12 4l9 5.500ZM5 9.500V18M9.700 9.500V18M14.300 9.500V18M19 9.500V18M3 18h18v2.500H3Z" />,
    <>
      <path d="M5 9.500h14V18H5Z" fill="#e9c98a" />
      <path d="M3 9.500 12 4l9 5.500Z" fill="#c8553a" />
      <path d="M3 18h18v2.500H3Z" fill="#b4b9c1" />
    </>,
  ),
  scales: icon(
    <path d="M12 3v17M8 20.500h8M4 6.500h16M4 6.500 1.800 13h4.400ZM20 6.500 17.800 13h4.400ZM1.800 13c0 2.500 4.400 2.500 4.400 0M17.800 13c0 2.500 4.400 2.500 4.400 0" />,
    <>
      <path d="M4 6.500 1.800 13h4.400ZM20 6.500 17.800 13h4.400Z" fill="#f8e3a0" />
      <path
        d="M1.800 13c0 2.500 4.400 2.500 4.400 0ZM17.800 13c0 2.500 4.400 2.500 4.400 0Z"
        fill="#f0c648"
      />
    </>,
  ),
  helmet: icon(
    <path fill="currentColor" strokeWidth={0.5} d={HELMET.crest + HELMET.face} />,
    null,
    <g strokeWidth="1">
      <path d={HELMET.crest} fill="#dc5a3c" />
      <path d={HELMET.face} fill="#d09a4a" />
    </g>,
  ),
  swords: icon(
    <path d="M4 3l12 13M20 3 8 16M13.500 17.500l4-3.500M10.500 17.500l-4-3.500M16.500 16.500 20 20.500M7.500 16.500 4 20.500" />,
    <>
      <path d="M4 3l12 13M20 3 8 16" stroke="#b4b9c1" strokeWidth="4.500" />
    </>,
  ),
  wounds: icon(
    <path d="M12 20.500C5 15.500 3 12 3 8.500 3 5.500 5 4 7.300 4 9.500 4 11 5.200 12 7c1-1.800 2.500-3 4.700-3C19 4 21 5.500 21 8.500c0 3.500-2 7-9 12ZM12.500 9l-2 3h3l-2 3" />,
    <>
      <path
        d="M12 20.500C5 15.500 3 12 3 8.500 3 5.500 5 4 7.300 4 9.500 4 11 5.200 12 7c1-1.800 2.500-3 4.700-3C19 4 21 5.500 21 8.500c0 3.500-2 7-9 12Z"
        fill="#f0917d"
      />
    </>,
  ),
  /** A horse, which is how an army travels. */
  march: icon(
    <>
      <path d="M7 21c0-5 4-6.500 4-10-2 1.500-3.500 2-5 2.500-1.500.500-3-1-2.500-2.500L6.500 5.500 11 3.500V1.500l2.500 1.700C18.500 4.500 20.500 9 20 21Z" />
      <path d="M8.700 7.500h.01M14 6.500c2 2.500 3 6 3 11" />
    </>,
    <>
      <path
        d="M7 21c0-5 4-6.500 4-10-2 1.500-3.500 2-5 2.500-1.500.500-3-1-2.500-2.500L6.500 5.500 11 3.500V1.500l2.500 1.700C18.500 4.500 20.500 9 20 21Z"
        fill="#c99c6a"
      />
    </>,
  ),
  /** More of them each time. */
  ramp: icon(
    <path d="M4.500 21v-6M4.500 15 3 13l1.500-3L6 13ZM12 21V11M12 11l-1.700-2.300L12 5l1.700 3.700ZM19.500 21V7M19.500 7l-1.800-2.500L19.500 1l1.800 3.500Z" />,
    <>
      <path d="M1.500 21v-3h6v-3h7.500v-4h7.500v10Z" fill="#e9c98a" />
      <path
        d="M4.500 15 3 13l1.500-3L6 13ZM12 11l-1.700-2.300L12 5l1.700 3.700ZM19.500 7l-1.800-2.500L19.500 1l1.800 3.500Z"
        fill="#b4b9c1"
      />
    </>,
  ),
  /** A branch of olive. */
  truce: icon(
    <>
      <path d="M4 21.500C9 18 14 12.500 17 6.500" />
      <path d={OLIVE} fill="currentColor" strokeWidth="0.500" />
    </>,
    null,
    <path d={OLIVE} fill="#7fae5f" strokeWidth="1" />,
  ),
  ship: icon(
    <path d="M3 14.500h18c-1 4-3 5.500-5 5.500H8c-2 0-4-1.500-5-5.500ZM12 14.500V3M12 4c4 1 6 4 6 8h-6M12 5c-3 1-4.500 4-4.500 7H12" />,
    <>
      <path d="M3 14.500h18c-1 4-3 5.500-5 5.500H8c-2 0-4-1.500-5-5.500Z" fill="#b9824a" />
      <path d="M12 4c4 1 6 4 6 8h-6Z" fill="#fffdf6" />
      <path d="M12 5c-3 1-4.500 4-4.500 7H12Z" fill="#dc5a3c" />
    </>,
  ),
  flag: icon(
    <path d="M6 21.500V3M6 4c4-2 7 2 12 0v9c-5 2-8-2-12 0" />,
    <>
      <path d="M6 4c4-2 7 2 12 0v9c-5 2-8-2-12 0Z" fill="#dc5a3c" />
    </>,
  ),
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

/** The Grey among the other pictures of the rules. */
export const WolfIcon = icon(
  <g transform="translate(12 12) scale(0.9)" fill="#a3a9b3" strokeWidth="1.500">
    {SIGNS.grey}
  </g>,
);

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
