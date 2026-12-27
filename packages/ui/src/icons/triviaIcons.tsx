import { icon } from '@colosseum/ui/icons/icons';

const FLAME =
  'M12 2.500c3 2.600 4.300 4.700 4.300 7a4.300 4.300 0 0 1-8.600 0c0-1.500.7-2.700 1.800-3.700.3 1 .8 1.600 1.500 1.900-.3-1.900 0-3.600 1-5.200Z';
const MOON = 'M15.500 3.500a9 9 0 1 0 5 12.300A7.500 7.500 0 0 1 15.500 3.500Z';
const STAR =
  'M12 2.500l2.600 6.300 6.800.5-5.200 4.400 1.600 6.600L12 16.700l-5.800 3.600 1.600-6.600-5.200-4.400 6.800-.5Z';
const EYE =
  'M2.500 12C5 7.800 8.300 5.700 12 5.700s7 2.100 9.500 6.300c-2.500 4.200-5.800 6.300-9.500 6.300S5 16.200 2.500 12Z';
const POT = 'M4.500 9h15c1 5-1.200 10-7.500 10S3.500 14 4.500 9Z';
const BLADE = 'M12 2.500l2.300 3.300V14H9.700V5.800Z';
const SERPENT =
  'M17.500 6.500c0-2.200-1.700-3.500-3.700-3.500-2.300 0-3.800 1.500-3.800 3.500 0 4.500 6.500 3.500 6.500 8 0 2.300-2 3.800-4.700 3.800-2.300 0-4.300-1.300-5.300-3.300';
const HEART =
  'M12 20.500C5.500 16 3 12.800 3 9.300A4.600 4.600 0 0 1 12 7.500a4.600 4.600 0 0 1 9 1.800c0 3.500-2.500 6.700-9 11.200Z';
const WINGS =
  'M12 9.500C9.500 5 5.500 4 2.500 5c.3 4 2 6.700 5 7.500-1.700 1.300-2.300 3.200-1.700 5.500 3 .3 5.200-1 6.200-4 1 3 3.200 4.300 6.200 4 .6-2.300 0-4.200-1.700-5.500 3-.8 4.700-3.500 5-7.500-3-1-7 0-9.500 4.500Z';

/** What belongs to Hecate. Each player goes by one, so nobody is told apart by color alone. */
export const SIGIL_ICONS = [
  icon(
    <>
      <path d={FLAME} />
      <path d="M8.500 15h7M9.500 15l1.200 6.500h2.600L14.500 15" />
    </>,
    <>
      <path d={FLAME} fill="#ff9d3b" />
      <path d="M9.500 15h5l-1.200 6.500h-2.600Z" fill="#b57f4a" />
    </>,
  ),
  icon(
    <>
      <circle cx="12" cy="6.500" r="4" />
      <path d="M12 10.500v11M12 17.500h4M12 21h4" />
    </>,
    <circle cx="12" cy="6.500" r="4" fill="#e8c25a" />,
  ),
  icon(<path d={MOON} />, <path d={MOON} fill="#b9c9f5" />),
  icon(<path d={STAR} />, <path d={STAR} fill="#f2df7a" />),
  icon(
    <>
      <path d={SERPENT} strokeWidth={3.8} />
      <path d="M17.500 6.500l3 1.500" />
    </>,
    undefined,
    <path d={SERPENT} stroke="#6fcf97" strokeWidth={1.4} />,
  ),
  icon(
    <>
      <path d={BLADE} />
      <path d="M7 14h10M12 14v7.500M10.500 21.500h3" />
    </>,
    <path d={BLADE} fill="#c9d3dc" />,
  ),
  icon(
    <>
      <path d={POT} />
      <path d="M3 9h18M7.500 19l-1.500 2.500M16.500 19l1.500 2.500M9.500 5.500V4M14 5.500V3" />
    </>,
    <path d={POT} fill="#7ac28a" />,
  ),
  icon(
    <>
      <path d={WINGS} />
      <path d="M12 8v8M12 8l-2-3.500M12 8l2-3.500" />
    </>,
    <path d={WINGS} fill="#d79be0" />,
  ),
] as const;

const COIN = <circle cx="12" cy="12" r="9" fill="#e0a94a" />;
const BUBBLE = 'M4 4.500h16v11h-9l-4.500 4v-4H4Z';
const BOOK =
  'M12 6.500C9.500 4.800 6.500 4.500 3 5v13.500c3.500-.5 6.500-.2 9 1.500 2.500-1.700 5.500-2 9-1.500V5c-3.500-.5-6.500-.2-9 1.500Z';
const LEAF = 'M20 4C10 4 4.500 8.500 4.500 14.500c0 2 .8 3.500 2 4.500C14 19.500 20 14 20 4Z';
const PILLARS = 'M12 3 3 8.500h18Z';

export const TRIVIA_ICONS = {
  chip: icon(
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5.500" />
      <path d="M12 3v3.500M12 17.500V21M3 12h3.500M17.500 12H21" />
    </>,
    COIN,
  ),
  invite: icon(
    <>
      <path d="M12 15V3.500M8 7l4-4 4 4" />
      <path d="M7 11H4.500v10h15V11H17" />
    </>,
  ),
  obscure: icon(
    <>
      <path d={EYE} />
      <circle cx="12" cy="12" r="2.800" />
      <path d="M4 20 20 4" />
    </>,
    <path d={EYE} fill="#9aa7c9" />,
  ),
  easy: icon(
    <path d="M20 4 9 15M20 4l-3 .5M20 4l-.5 3M9 15c-3.500-.5-5.500 2-5 5.500 3.500.5 6-1.500 5-5.500Z" />,
    <path d="M9 15c-3.500-.5-5.500 2-5 5.500 3.500.5 6-1.500 5-5.500Z" fill="#f4efe4" />,
  ),
  confusing: icon(
    <>
      <path d={BUBBLE} />
      <path d="M10 8.300c.3-1 1-1.500 2-1.500 1.200 0 2.100.8 2.100 1.800 0 1.400-2.100 1.500-2.100 2.900M12 13.300v.01" />
    </>,
    <path d={BUBBLE} fill="#e0a3a0" />,
  ),
  good: icon(<path d={HEART} />, <path d={HEART} fill="#e4706f" />),
  screen: icon(
    <>
      <path d="M3.500 10h17v10h-17ZM3.500 10l-.8-3.700L19 3l.8 3.600Z" />
      <path d="M7.500 9.300 6 5.600M12.500 8.300 11 4.600M17.300 7.300l-1.500-3.600" />
    </>,
    <path d="M3.500 10h17v10h-17Z" fill="#7f93d6" />,
  ),
  page: icon(
    <>
      <path d={BOOK} />
      <path d="M12 6.500V20" />
    </>,
    <path d={BOOK} fill="#d9a066" />,
  ),
  myth: icon(
    <>
      <path d={PILLARS} />
      <path d="M5.500 8.500v9M10 8.500v9M14 8.500v9M18.500 8.500v9M3 20.500h18M4 17.500h16" />
    </>,
    <path d={PILLARS} fill="#e6d9b8" />,
  ),
  nature: icon(
    <>
      <path d={LEAF} />
      <path d="M3.500 21C7 14.500 11 10.500 15.500 8" />
    </>,
    <path d={LEAF} fill="#7fbf7f" />,
  ),
  world: icon(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 2.500 4.200 5.500 4.200 9S15 18.500 12 21c-3-2.500-4.200-5.500-4.200-9S9 5.500 12 3Z" />
    </>,
    <circle cx="12" cy="12" r="9" fill="#6fb3c9" />,
  ),
  play: icon(
    <>
      <path d="M4 4h16v16H4Z" />
      <path
        d="M8.500 8.500v.01M15.500 8.500v.01M12 12v.01M8.500 15.500v.01M15.500 15.500v.01"
        strokeWidth={2.6}
      />
    </>,
    <path d="M4 4h16v16H4Z" fill="#c98bc4" />,
  ),
};
