import type { ReactNode } from 'react';

export interface IconProps {
  size?: number;
}

interface DrawnProps extends IconProps {
  /** With its own colors besides that of its lines, where they have no other meaning. */
  colored?: boolean;
}

/**
 * Decorative by design: the control that holds an icon carries its accessible name. Colors lie
 * under the lines, or over them if the lines would hide them.
 */
export function icon(paths: ReactNode, under?: ReactNode, over?: ReactNode) {
  return function Icon({ size = 24, colored = false }: DrawnProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        style={colored ? { color: 'var(--icon-line, currentColor)' } : undefined}
      >
        {colored && (
          <g stroke="none" style={{ opacity: 'var(--fills, 1)' }}>
            {under}
          </g>
        )}
        {paths}
        {colored && over}
      </svg>
    );
  };
}

export const ColosseumIcon = icon(
  <>
    <path d="M2 20.5h20M3 20.5V9.2C5.4 7.7 8.5 7 12 7V4.2c3.6.1 6.8 1 9 2.4v13.9" />
    <path d="M3 13.5h18M12 7c3.5 0 6.6.7 9 2.2" />
    <path d="M5.5 20.5v-2.7a1.5 1.5 0 0 1 3 0v2.7M10.5 20.5v-2.7a1.5 1.5 0 0 1 3 0v2.7M15.5 20.5v-2.7a1.5 1.5 0 0 1 3 0v2.7" />
    <path d="M6 13.5v-1.7a1 1 0 0 1 2 0v1.7M11 13.5v-1.7a1 1 0 0 1 2 0v1.7M16 13.5v-1.7a1 1 0 0 1 2 0v1.7" />
  </>,
);

export const RestartIcon = icon(
  <>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4" />
    <path d="M19.7 3.3v4.2h-4.2" />
  </>,
);

/** A map seen from above, and which way it turns. */
export const TurnLeftIcon = icon(
  <>
    <path d="M4.5 9.5C6 6 9 4.5 12.2 4.5c4.2 0 7.3 3.2 7.3 7" />
    <path d="M3.5 5v4.7h4.7M12 11.5l6 3.2-6 3.3-6-3.3Z" />
  </>,
);
export const TurnRightIcon = icon(
  <>
    <path d="M19.5 9.5C18 6 15 4.5 11.8 4.5c-4.2 0-7.3 3.2-7.3 7" />
    <path d="M20.5 5v4.7h-4.7M12 11.5l6 3.2-6 3.3-6-3.3Z" />
  </>,
);

/** A tile, and the way it goes around. */
export const RotateIcon = icon(
  <>
    <path d="M12 8.2 15.4 10.1v3.8L12 15.8 8.600 13.900V10.100Z" />
    <path d="M19.8 9.200A8.400 8.400 0 1 0 20.400 12M20.600 4.800V9.400H16" />
  </>,
);

export const SunIcon = icon(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2.7M12 18.8v2.7M2.5 12h2.7M18.8 12h2.7M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9" />
  </>,
);

export const MoonIcon = icon(
  <path d="M19.8 14.3A8.3 8.3 0 0 1 9.7 4.2a8.3 8.3 0 1 0 10.1 10.1Z" />,
);

export const VisionIcon = icon(
  <>
    <path d="M2.5 12c2.5-4.3 5.7-6.5 9.5-6.5s7 2.2 9.5 6.5c-2.5 4.3-5.7 6.5-9.5 6.5S5 16.3 2.5 12Z" />
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 8.8a3.2 3.2 0 0 1 0 6.4Z" fill="currentColor" />
  </>,
);

export const LanguageIcon = icon(
  <>
    <path d="M6 5.5h11.5M6 18.5h11.5" />
    <path d="M6 3.5a2 2 0 0 0 0 4M17.5 3.5a2 2 0 0 1 0 4M6 16.5a2 2 0 0 0 0 4M17.5 16.5a2 2 0 0 1 0 4M7 7.5v9M16.5 7.5v9" />
    <path d="M9.7 14.5l2-5 2 5M10.4 13h2.7" />
  </>,
);

export const KeyIcon = icon(
  <>
    <circle cx="7.5" cy="16.5" r="4" />
    <path d="M10.4 13.6 20 4M16 8l3 3M13 11l2 2" />
  </>,
);

/** Two of Artemis's arrows, crossed. */
export const CloseIcon = icon(
  <>
    <path d="M4.5 19.5 16.5 7.5M19.5 19.5 7.5 7.5" />
    <path d="M19.8 4.2l-1.5 5-3.5-3.5ZM4.2 4.2l1.5 5 3.5-3.5Z" fill="currentColor" />
    <path d="M7.4 16.6H4M9.4 14.6H6M16.6 16.6H20M14.6 14.6H18" />
  </>,
);

/** What is thrown away goes in the urn. */
export const RemoveIcon = icon(
  <>
    <path d="M8.8 3.5h6.4M10 3.5v3.3C7.5 7.8 6.3 9.6 6.3 12c0 3.4 1.8 6.2 4.2 7.8h3c2.4-1.6 4.2-4.4 4.2-7.8 0-2.4-1.2-4.2-3.7-5.2V3.5M9 20.8h6" />
    <path d="M10 5.2C6.3 4.4 3.9 6.6 6.6 10M14 5.2c3.7-.8 6.1 1.4 3.4 4.8M9.6 13h4.8" />
  </>,
);

/** The same vase, with a plus. */
export const AddIcon = icon(
  <>
    <path d="M8.8 3.5h6.4M10 3.5v3.3C7.5 7.8 6.3 9.6 6.3 12c0 3.4 1.8 6.2 4.2 7.8h3c2.4-1.6 4.2-4.4 4.2-7.8 0-2.4-1.2-4.2-3.7-5.2V3.5M9 20.8h6" />
    <path d="M10 5.2C6.3 4.4 3.9 6.6 6.6 10M14 5.2c3.7-.8 6.1 1.4 3.4 4.8M9.6 13h4.8M12 10.6v4.8" />
  </>,
);

/** On its way out of a room, to whoever is asked in. */
export const InviteIcon = icon(
  <>
    <path d="M12 15V3.500M8 7l4-4 4 4" />
    <path d="M7 11H4.500v10h15V11H17" />
  </>,
);

/** The way into a temple. */
export const JoinIcon = icon(
  <>
    <path d="M2.8 8.2 12 3l9.2 5.2ZM5.5 8.2v11.8M18.5 8.2v11.8M2.8 20.5h18.4" />
    <path d="M12 20.5V12M8.8 15 12 11.8l3.2 3.2" />
  </>,
);

const TRUMPET = 'M2.8 13.8 14.5 8 19 3l2.7 9.2-6.5-.7L3.6 15.8Z';
const PENNANT = 'M6.5 14.7v7l2.8-1.9 2.8 1.9v-9';

/** What a herald blows to call people together, with its pennant. */
export const HeraldIcon = icon(
  <>
    <path d={TRUMPET} />
    <path d={PENNANT} />
  </>,
  <>
    <path d={PENNANT} fill="#c8402f" />
    <path d={TRUMPET} fill="#f0c648" />
  </>,
);

/** An arrow into a bowl. */
export const SaveIcon = icon(
  <>
    <path d="M12 3.2v10.6M8.2 10.2 12 14l3.8-3.8" />
    <path d="M3.8 12.5c0 4.6 3.5 6.7 8.2 6.7s8.2-2.1 8.2-6.7M8.5 21h7" />
  </>,
);

export const ShuffleIcon = icon(
  <>
    <path d="M12 2.8 20.3 7.4v9.2L12 21.2l-8.3-4.6V7.4ZM3.7 7.4 12 12l8.3-4.6M12 12v9.2" />
    <path
      d="M12 7.4v.01M6.4 11.9v.01M9.3 17.2v.01M14.7 14v.01M16.2 15.6v.01M17.7 13.2v.01"
      strokeWidth={2.2}
    />
  </>,
);

export const DropperIcon = icon(
  <>
    <path d="M12.8 7.2l4 4-7.7 7.7-4.4 1.2-.8-.8 1.2-4.4Z" />
    <path d="M11.3 5.7l7 7M14.3 8.7l2.3-2.6a2.3 2.3 0 0 1 3.3-.1 2.3 2.3 0 0 1-.1 3.3l-2.6 2.3" />
  </>,
);

/** A herald's horn. */
export const HearIcon = icon(
  <>
    <path d="M3.2 10.2v3.6l4.3.4 7 4.8V5l-7 4.8ZM7.5 9.8v4.4" />
    <path d="M17.4 9.3a4 4 0 0 1 0 5.4M19.8 6.8a7.6 7.6 0 0 1 0 10.4" />
  </>,
);
export const ChevronIcon = icon(<path d="M9 5l7 7-7 7" />);
export const BackIcon = icon(<path d="M15 5l-7 7 7 7" />);

export const CheckIcon = icon(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M7.8 12.3l2.8 2.8 5.6-6" />
  </>,
);

export const AlertIcon = icon(
  <>
    <path d="M12 3.5 22 20.5H2Z" />
    <path d="M12 10v4.5M12 17.4v.1" />
  </>,
);

export const InfoIcon = icon(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5M12 7.6v.1" />
  </>,
);

export const ColumnIcon = icon(
  <>
    <path d="M4 20.5h16M6 17.5h12M5 6.5h14M7.5 9.5h9" />
    <path d="M5 6.5a1.5 1.5 0 1 1 1.5-1.5h11A1.5 1.5 0 1 1 19 6.5M8.5 9.5v8M12 9.5v8M15.5 9.5v8" />
  </>,
);

export const LaurelIcon = icon(
  <>
    <path d="M9.5 20.5C5.5 18.5 3.8 14 5 7M14.5 20.5c4-2 5.7-6.5 4.5-13.5" />
    <path d="M5 7c-1.6-.6-2.2-1.9-1.9-3.5C4.7 4 5.3 5.3 5 7ZM4.7 11.5c-1.7 0-2.7-1-2.9-2.6 1.7-.1 2.7.9 2.9 2.6ZM5.9 15.8c-1.6.5-2.9-.1-3.6-1.6 1.6-.6 2.9 0 3.6 1.6ZM19 7c1.6-.6 2.2-1.9 1.9-3.5C19.3 4 18.7 5.3 19 7ZM19.3 11.5c1.7 0 2.7-1 2.9-2.6-1.7-.1-2.7.9-2.9 2.6ZM18.1 15.8c1.6.5 2.9-.1 3.6-1.6-1.6-.6-2.9 0-3.6 1.6Z" />
  </>,
  null,
  <path
    stroke="none"
    d="M5 7c-1.6-.6-2.2-1.9-1.9-3.5C4.7 4 5.3 5.3 5 7ZM4.7 11.5c-1.7 0-2.7-1-2.9-2.6 1.7-.1 2.7.9 2.9 2.6ZM5.9 15.8c-1.6.5-2.9-.1-3.6-1.6 1.6-.6 2.9 0 3.6 1.6ZM19 7c1.6-.6 2.2-1.9 1.9-3.5C19.3 4 18.7 5.3 19 7ZM19.3 11.5c1.7 0 2.7-1 2.9-2.6-1.7-.1-2.7.9-2.9 2.6ZM18.1 15.8c1.6.5 2.9-.1 3.6-1.6-1.6-.6-2.9 0-3.6 1.6Z"
    fill="#8fbf6a"
  />,
);

/** How a day went, told apart by how full the circle is. */
export const FullMark = icon(<circle cx="12" cy="12" r="8" fill="currentColor" />);
export const HalfMark = icon(
  <>
    <circle cx="12" cy="12" r="8" strokeWidth={2.4} />
    <path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" />
  </>,
);
export const EmptyMark = icon(<circle cx="12" cy="12" r="8" strokeWidth={2.4} />);

export const LockIcon = icon(<path d="M5 11h14v10H5ZM8 11V7.500a4 4 0 0 1 8 0V11M12 14.500v3" />);

export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);
export const MinusIcon = icon(<path d="M5 12h14" />);
export const EqualsIcon = icon(<path d="M5 9h14M5 15h14" />);

/** Nike's wings on either side of a wreath. */
export const NikeIcon = icon(
  <>
    <circle cx="12" cy="12.5" r="3" />
    <path d="M9 11C6.5 11 3.5 8.5 2 4.5 6 5 8.7 6.8 10.2 9.9M9 13.5C6.7 13.9 4.3 12.9 2.6 10.5M9.6 15C8 16.3 6 16.2 4.3 15" />
    <path d="M15 11c2.5 0 5.5-2.5 7-6.5-4 .5-6.7 2.3-8.2 5.4M15 13.5c2.3.4 4.7-.6 6.4-3M14.4 15c1.6 1.3 3.6 1.2 5.3 0" />
    <path d="M10.5 15.5 9 21M13.5 15.5 15 21" />
  </>,
  <>
    <path
      d="M10.2 9.9C8.7 6.8 6 5 2 4.5L2.6 10.5 4.3 15C6 16.2 8 16.3 9.6 15ZM13.8 9.9C15.3 6.8 18 5 22 4.5L21.4 10.5 19.7 15C18 16.200 16 16.300 14.400 15Z"
      fill="#f0c648"
    />
    <circle cx="12" cy="12.5" r="3" fill="#e9c98a" />
  </>,
);

/** A question, cut like an inscription. In color it is written on a scroll. */
export const QuestionIcon = icon(
  <>
    <path d="M7.5 8.5C7.5 5.5 9.5 4 12 4s4.5 1.5 4.5 4.2c0 3.3-4.5 3.5-4.5 7.3" />
    <path d="M6 8.5h3M10.5 15.5h3" />
    <circle cx="12" cy="19.5" r="1" fill="currentColor" />
  </>,
  <>
    <path d="M4 1.5h16v21H4Z" fill="#f3e2ba" />
    <path
      d="M3 .3h18a1 1 0 0 1 0 2.200H3a1 1 0 0 1 0-2.200ZM3 21.500h18a1 1 0 0 1 0 2.200H3a1 1 0 0 1 0-2.200Z"
      fill="#b9824a"
    />
  </>,
);

export const ICONS = {
  ColosseumIcon,
  RestartIcon,
  SunIcon,
  MoonIcon,
  VisionIcon,
  LanguageIcon,
  KeyIcon,
  CloseIcon,
  RemoveIcon,
  AddIcon,
  InviteIcon,
  JoinIcon,
  HeraldIcon,
  SaveIcon,
  ShuffleIcon,
  DropperIcon,
  HearIcon,
  ChevronIcon,
  BackIcon,
  CheckIcon,
  AlertIcon,
  InfoIcon,
  ColumnIcon,
  LaurelIcon,
  FullMark,
  HalfMark,
  EmptyMark,
  LockIcon,
  PlusIcon,
  MinusIcon,
  EqualsIcon,
  NikeIcon,
  QuestionIcon,
};
