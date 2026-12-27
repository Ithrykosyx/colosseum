import type { Hex } from '@/pallas/engine/hex';

export const LANDS = ['forest', 'quarry', 'pasture', 'farm'] as const;
export type Land = (typeof LANDS)[number];

/** Their edge must be closed in peace, and they are fortified in war. The other lands lie open. */
export type Walled = 'forest' | 'quarry';
export const isWalled = (land: Land): land is Walled => land === 'forest' || land === 'quarry';

export const GOODS = ['wood', 'stone', 'wool', 'food', 'gold'] as const;
export type Good = (typeof GOODS)[number];
export const YIELD: Record<Land, Good> = {
  forest: 'wood',
  quarry: 'stone',
  pasture: 'wool',
  farm: 'food',
};

export const GODS = [
  'zeus',
  'hera',
  'poseidon',
  'demeter',
  'athena',
  'apollo',
  'artemis',
  'ares',
  'aphrodite',
  'hephaestus',
  'hermes',
  'dionysus',
] as const;
export type God = (typeof GODS)[number];

export interface Design {
  /** One land for each side, clockwise. */
  lands: readonly Land[];
  temple: God | null;
}
/** A tile that has been laid. A place that nothing fits becomes a lake, which has no lands. */
export interface Tile extends Hex, Design {
  /** What must be rolled for it to give anything. Null if there is no disc on it. */
  number: number | null;
  /** Where the Grey came back. It is a zone of its own, however small. */
  isOutpost?: boolean;
}

export const isLake = ({ lands }: Pick<Design, 'lands'>) => lands.length === 0;

/** How the lands divide a tile: into thirds, or into sixths, which fit in fewer places. */
export const MODES = ['standard', 'chaos'] as const;
export type Mode = (typeof MODES)[number];
/** How many sides a tile is turned at a time. Thirds that only turn by thirds always line up. */
export const TURN_STEP: Record<Mode, number> = { standard: 2, chaos: 1 };

const LETTERS: Record<string, Land> = { f: 'forest', q: 'quarry', p: 'pasture', a: 'farm' };
const read = (letters: string) => Array.from(letters, (letter) => LETTERS[letter] ?? 'pasture');

type Counted = readonly (readonly [string, number])[];
/** How many of each design there are. Every one has a twin with forest and quarry exchanged. */
const TWINNED: Record<Mode, Counted> = {
  standard: [
    ['ffpppp', 3],
    ['ffaaaa', 3],
    ['ffppaa', 3],
    ['ffaapp', 2],
    ['ffffpp', 3],
    ['ffffaa', 3],
    ['ffqqpp', 3],
    ['ffqqaa', 3],
    ['ffffqq', 3],
    ['ffffff', 1],
  ],
  chaos: [
    ['ffpppp', 3],
    ['ffaaaa', 3],
    ['ffppaa', 2],
    ['fppppp', 3],
    ['faaaaa', 3],
    ['fppfaa', 2],
    ['fffppp', 2],
    ['fffaaa', 2],
    ['ffffpp', 1],
    ['fffffa', 1],
  ],
};
const SINGLE: Record<Mode, Counted> = {
  standard: [
    ['ppppaa', 3],
    ['ppaaaa', 3],
  ],
  chaos: [
    ['ffpqqa', 2],
    ['faaqpp', 5],
    ['fpqqaa', 2],
    ['qpffaa', 2],
    ['pppaaa', 5],
  ],
};
/** The land around the temple of each god, in their order. */
const TEMPLES: Record<Mode, readonly string[]> = {
  standard: [
    'pppppp',
    'aaaaaa',
    'ppppaa',
    'ppaaaa',
    'pppppp',
    'aaaaaa',
    'ffpppp',
    'qqaaaa',
    'ffaaaa',
    'qqpppp',
    'ppppaa',
    'ppaaaa',
  ],
  chaos: [
    'pppppp',
    'aaaaaa',
    'pppaaa',
    'pppaaa',
    'pppppp',
    'aaaaaa',
    'ffpppp',
    'qqaaaa',
    'ffaaaa',
    'qqpppp',
    'pppaaa',
    'pppaaa',
  ],
};

const twin = (letters: string) =>
  letters.replace(/[fq]/g, (letter) => (letter === 'f' ? 'q' : 'f'));

const deckOf = (mode: Mode): readonly Design[] => [
  ...[
    ...TWINNED[mode].flatMap(([a, n]) => [[a, n] as const, [twin(a), n] as const]),
    ...SINGLE[mode],
  ].flatMap(([letters, count]) =>
    Array.from({ length: count }, (): Design => ({ lands: read(letters), temple: null })),
  ),
  ...GODS.map((temple, index): Design => ({
    lands: read(TEMPLES[mode][index] ?? 'pppppp'),
    temple,
  })),
];
/** Every tile that can be drawn: 72, twelve of them with a temple. */
export const DECKS: Record<Mode, readonly Design[]> = {
  standard: deckOf('standard'),
  chaos: deckOf('chaos'),
};

/** As many discs as tiles. Two and twelve pay together, so they share the discs of one number. */
export const DISCS: readonly number[] = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12].flatMap((number) =>
  Array.from({ length: number === 2 || number === 12 ? 4 : 8 }, () => number),
);

/** Two and twelve are one number, so that no land is much worse than the rest. */
const numberOf = (rolled: number) => (rolled === 12 ? 2 : rolled);
export const pays = (number: number | null, rolled: number) =>
  number !== null && numberOf(number) === numberOf(rolled);
/** How many of the 36 ways two dice can fall pay land with this number. */
export const waysToRoll = (number: number) =>
  numberOf(number) === 2 ? 2 : 6 - Math.abs(7 - number);

/** The numbers that a closed region can get. The more tiles it has, the likelier they are. */
export const RANGES = [
  { tiles: 10, from: 5, to: 9 },
  { tiles: 7, from: 4, to: 10 },
  { tiles: 4, from: 3, to: 11 },
  // Twelve is left out, for it is the same number as two.
  { tiles: 1, from: 2, to: 11 },
] as const;
/** Added to the dice that are rolled for a closed region. */
export const HEAD_START = 4;
/** Brings everyone gold, so no land has it for its own. A coin makes it one more or one less. */
export const GOLDEN = 7;
/** Past the highest number of its range, a region starts again from the lowest. */
export function numberFor(tiles: number, rolled: number): number {
  const { from, to } = RANGES.find((range) => tiles >= range.tiles) ?? RANGES[3];
  return from + ((rolled + HEAD_START - from) % (to - from + 1));
}
