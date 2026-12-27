import { block, type Block, type Kind } from '@/vulcan/engine/blocks';
import {
  crib,
  deck,
  DECK,
  gable,
  moved,
  pillar,
  quarter,
  set,
  temple,
  wall,
} from '@/vulcan/engine/build';
import { nth } from '@/vulcan/engine/lists';
import type { Medals } from '@/vulcan/engine/match';
import { ROME } from '@/vulcan/engine/rome';
import type { Power } from '@/vulcan/engine/weapons';

export interface Level {
  id: LevelId;
  blocks: () => Block[];
  medals: Medals;
  powers?: readonly Power[];
}

/** Greece, and then Rome. */
export const CHAPTERS = [
  [
    'kindling',
    'colonnade',
    'greekFire',
    'steps',
    'shelf',
    'twins',
    'mist',
    'vault',
    'vesta',
    'aqueduct',
    'underworld',
    'moonrise',
    'horse',
    'cerberus',
    'colossus',
  ],
  [
    'insula',
    'archway',
    'testudo',
    'ranks',
    'triumph',
    'mint',
    'baths',
    'granary',
    'lighthouse',
    'bridge',
    'market',
    'column',
    'pantheon',
    'circus',
    'amphitheater',
  ],
] as const;
export const LEVEL_IDS = [...CHAPTERS[0], ...CHAPTERS[1]] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

const D = DECK;

/** The lesson everyone is offered first: something to hit, something to topple and a fire pot. */
export const lesson = (): Block[] => [
  ...deck(0, 0, 7, 3),
  ...wall([0, D, 0], 4.5, 3, 'timber'),
  set('gold', [-1.4, D + 2.7, 0]),
  set('gold', [1.4, D + 2.7, 0]),
  set('fire', [2.9, D, 0], 0.9),
];

function pyramid(): Block[] {
  const blocks = deck(0, 0, 7, 7);
  [5, 3.6, 2.2].forEach((width, step) => {
    const count = Math.round(width / 1.2);
    const size = width / count;
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < count; j++) {
        blocks.push(
          set(
            step === 1 ? 'timber' : 'marble',
            [(i + 0.5) * size - width / 2, D + step * 0.9, (j + 0.5) * size - width / 2],
            [size, 0.9, size],
          ),
        );
      }
    }
  });
  blocks.push(set('gold', [0, D + 2.7, 0], 1.1, 3));
  for (const [x, z] of [
    [-2.15, 2.15],
    [2.15, -2.15],
  ] as const) {
    blocks.push(set('gold', [x, D + 0.9, z], 0.65));
  }
  return blocks;
}

/** Shelves of timber between marble posts, with a gorgon beside every piece of gold. */
function shelves(): Block[] {
  const blocks = deck(0, 0, 7, 3);
  for (let shelf = 0; shelf < 3; shelf++) {
    const y = D + shelf * 1.8;
    for (const x of [-2.4, 0, 2.4]) blocks.push(set('marble', [x, y, 0], [0.7, 1.4, 1]));
    blocks.push(block('timber', [-1.4, y + 1.6, 0], [2.8, 0.4, 1.6]));
    blocks.push(block('timber', [1.4, y + 1.6, 0], [2.8, 0.4, 1.6]));
    const flip = shelf % 2 ? 1 : -1;
    blocks.push(set('gold', [flip * 1.2, y, 0], 0.8));
    blocks.push(set('gorgon', [-flip * 1.2, y, 0], 0.8));
  }
  blocks.push(set('gold', [0, D + 5.4, 0], 0.9, 2));
  return blocks;
}

function twins(): Block[] {
  const blocks: Block[] = [];
  for (const x of [-3, 3]) {
    blocks.push(...deck(x, 0, 2.8, 2.8));
    blocks.push(...crib([x, D, 0], 9, (layer) => (layer % 4 === 3 ? 'marble' : 'timber')));
    blocks.push(set('gold', [x, D + 5.4, 0], 1, 2));
  }
  blocks.push(...deck(0, 0, 1.6, 1.6, 1.4), set('fire', [0, 1.4, 0], 1.3));
  return blocks;
}

function gate(): Block[] {
  const blocks = deck(0, 0, 8, 4);
  for (const x of [-2.6, 2.6]) blocks.push(...crib([x, D, 0], 6, 'marble'));
  for (const x of [-0.9, 0, 0.9]) {
    for (let y = 0; y < 3; y++) blocks.push(set('mist', [x, D + y * 1.2, 0], [0.9, 1.2, 0.9]));
  }
  blocks.push(block('timber', [0, D + 3.8, 0], [7.2, 0.4, 1.8]));
  blocks.push(set('gold', [0, D + 4, 0], 1, 2));
  for (const x of [-2.6, 2.6]) blocks.push(set('gold', [x, D + 4, 0], 0.9));
  return blocks;
}

/** Gold behind marble under a roof of iron, which only comes down from above or from below. */
function vault(): Block[] {
  const blocks = deck(0, 0, 6, 6);
  for (const x of [-1.9, 1.9]) {
    for (const z of [-1.9, 0, 1.9]) blocks.push(set('marble', [x, D, z], [1.2, 2, 1.2]));
  }
  for (const z of [-1.9, 1.9]) blocks.push(set('marble', [0, D, z], [2.4, 2, 1]));
  for (const x of [-0.65, 0.65]) blocks.push(set('gold', [x, D, 0], 1));
  for (const x of [-1.5, 0, 1.5]) {
    blocks.push(block(x ? 'timber' : 'iron', [x, D + 2.2, 0], [1.5, 0.4, 5]));
  }
  blocks.push(set('fire', [0, D + 2.4, 0], 1), set('gold', [0, D + 2.4, 1.7], 0.8));
  return blocks;
}

function vesta(): Block[] {
  const blocks = [...deck(0, 0, 9, 4)];
  for (const x of [-3.2, 3.2]) {
    blocks.push(...crib([x, D, 0], 5, 'timber'), set('gold', [x, D + 3, 0], 1));
  }
  blocks.push(...temple([0, D, 0], 2, 2, 'marble', 'marble'));
  blocks.push(set('hearth', [0, D + 2.5, 0], [1.1, 1, 1.1]));
  blocks.push(set('gold', [0, D, 0], 0.9, 2));
  return blocks;
}

/** Arches over arches, on piers that cannot be broken. */
function aqueduct(): Block[] {
  const blocks: Block[] = [];
  const piers = [-6, -2, 2, 6];
  for (const x of piers) blocks.push(...deck(x, 0, 2, 2.6));
  for (const x of piers) {
    blocks.push(
      set('marble', [x, D, 0], [1.2, 1.4, 1.6]),
      set('marble', [x, D + 1.4, 0], [1.2, 1.4, 1.6]),
    );
  }
  for (const x of [-4, 0, 4]) blocks.push(block('timber', [x, D + 3.05, 0], [4, 0.5, 1.8]));
  for (const x of piers) blocks.push(set('marble', [x * 0.95, D + 3.3, 0], [0.9, 1.3, 1.2]));
  for (const x of [-4, 0, 4]) {
    blocks.push(block('timber', [x * 0.975, D + 4.8, 0], [3.8, 0.4, 1.6]));
    blocks.push(set('gold', [x, D + 3.3, 0], 0.9), set('gold', [x, D + 5, 0], 0.8));
  }
  return blocks;
}

function moonrise(): Block[] {
  const blocks = deck(0, 0, 8, 8);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const [x, z] = [Math.cos(angle) * 3, Math.sin(angle) * 3];
    blocks.push(pillar([x, D, z], 3, 'marble', 0.95));
    if (i % 2 === 0) blocks.push(set('gold', [x, D + 3, z], 0.8));
    else blocks.push(set('marble', [x, D + 3, z], 0.9));
  }
  blocks.push(...moved(crib([0, 0, 0], 8, 'timber'), [0, D, 0]));
  blocks.push(set('gold', [0, D + 4.8, 0], 1.1, 3));
  return blocks;
}

/** Gold behind bars, right under the mark for whoever can open the ground. */
function underworld(): Block[] {
  const blocks = deck(0, 0, 7, 7);
  for (let i = 0; i < 8; i++) {
    const angle = ((i + 0.5) * Math.PI) / 4;
    blocks.push(pillar([Math.cos(angle) * 2.5, D, Math.sin(angle) * 2.5], 2.6, 'iron', 0.55));
  }
  for (const x of [-1.8, 0, 1.8]) {
    blocks.push(block('marble', [x, D + 2.85, 0], [1.8, 0.5, 5.6]));
  }
  blocks.push(set('marble', [0, D, 0], [1.4, 0.7, 1.4]));
  blocks.push(set('gold', [0, D + 0.7, 0], 1.1, 5));
  for (const [x, z] of [
    [-1.3, 0],
    [1.3, 0],
    [0, -1.3],
    [0, 1.3],
  ] as const) {
    blocks.push(set('gold', [x, D, z], 0.6));
  }
  for (const x of [-1.8, 1.8]) blocks.push(set('gorgon', [x, D + 3.1, 0], 0.8));
  return blocks;
}

/** The horse that was left before Troy, with gold in its belly instead of Greeks. */
function horse(): Block[] {
  const blocks = deck(0, 0, 8, 4);
  for (const x of [-2, 1.6]) {
    for (const z of [-0.8, 0.8]) blocks.push(set('timber', [x, D, z], [0.7, 2.2, 0.7]));
  }
  blocks.push(set('timber', [-0.2, D + 2.2, 0], [5, 0.4, 2.6]));
  for (const z of [-1.1, 1.1]) blocks.push(set('timber', [-0.2, D + 2.6, z], [5, 1.4, 0.4]));
  for (const x of [-2.5, 2.1]) blocks.push(set('timber', [x, D + 2.6, 0], [0.4, 1.4, 1.8]));
  for (const x of [-1.6, -0.2, 1.2]) blocks.push(set('gold', [x, D + 2.6, 0], 0.8));
  blocks.push(set('timber', [-0.2, D + 4, 0], [5.2, 0.4, 2.7]));
  // The neck, the head and the mane.
  blocks.push(set('timber', [1.7, D + 4.4, 0], [1.2, 1, 1.2]));
  blocks.push(set('timber', [1.8, D + 5.4, 0], [1.1, 0.9, 1.1]));
  blocks.push(set('timber', [2.2, D + 6.3, 0], [2.2, 0.8, 1]));
  blocks.push(set('gold', [1.9, D + 7.1, 0], 0.8, 2));
  blocks.push(set('marble', [-2.2, D + 4.4, 0], [0.7, 1.2, 0.7]));
  blocks.push(set('gold', [-0.6, D + 4.4, 0], 0.8));
  return blocks;
}

/** Three necks on one body, and two gorgons to keep it company. */
function cerberus(): Block[] {
  const blocks = deck(0, 0, 9, 5);
  for (const x of [-2.6, 0, 2.6]) {
    for (const z of [-1, 1]) blocks.push(set('marble', [x, D, z], [1.4, 1.2, 1.2]));
  }
  for (const x of [-1.95, 1.95]) blocks.push(set('iron', [x, D + 1.2, 0], [3.9, 0.5, 3.4]));
  for (const x of [-2.6, 0, 2.6]) {
    const layers = x ? 4 : 6;
    const top = D + 1.7 + layers * 0.6;
    blocks.push(
      ...crib([x, D + 1.7, 0], layers, (layer) => (layer % 2 ? 'marble' : 'timber')),
      set('marble', [x, top, 0], [1.5, 1, 1.7]),
      set('gold', [x, top + 1, 0], 0.9, x ? 2 : 3),
    );
  }
  for (const x of [-1.3, 1.3]) blocks.push(set('fire', [x, D, 0], 0.8));
  for (const x of [-3.9, 3.9]) blocks.push(set('gorgon', [x, D, 0], 0.8));
  return blocks;
}

/** A giant, standing with his hands out, with gold in each and a crown of it. */
function colossus(): Block[] {
  const blocks = deck(0, 0, 7, 4);
  const add = (kind: Kind, x: number, y: number, size: readonly [number, number, number]) =>
    blocks.push(set(kind, [x, D + y, 0], size));
  for (const x of [-1.2, 1.2]) {
    add('iron', x, 0, [1.4, 0.5, 2]);
    add('marble', x, 0.5, [1.1, 1.3, 1.2]);
    add('marble', x, 1.8, [1.1, 1.3, 1.2]);
  }
  add('marble', 0, 3.1, [3.6, 0.7, 1.5]);
  for (const x of [-0.85, 0.85]) {
    add('marble', x, 3.8, [1.7, 1.2, 1.5]);
    add('timber', x, 5, [1.7, 1.1, 1.5]);
  }
  // The arms are one beam, held down by the head.
  add('timber', 0, 6.1, [7.4, 0.6, 1.2]);
  add('marble', 0, 6.7, [1.5, 1.5, 1.4]);
  for (const x of [-3.2, 3.2]) add('gold', x, 6.7, [0.9, 0.9, 0.9]);
  blocks.push(set('gold', [0, D + 8.2, 0], 1, 3));
  blocks.push(set('fire', [0, D, 0], 0.8));
  for (const x of [-2.7, 2.7]) blocks.push(set('gold', [x, D, 0.8], 0.8));
  return blocks;
}

/** One after another, each asking for something the ones before it did not. */
export const LEVELS: readonly Level[] = [
  {
    id: 'kindling',
    medals: [2, 3, 6],
    blocks: () => [
      ...deck(0, 0, 6, 3),
      ...crib([0, D, 0], 6, 'timber'),
      set('gold', [0, D + 3.6, 0], 1),
      set('gold', [-2, D, 0], 0.9),
      set('gold', [2, D, 0], 0.9),
    ],
  },
  {
    id: 'colonnade',
    medals: [3, 4, 6],
    blocks: () => [
      ...deck(0, 0, 8.5, 4.4),
      ...temple([0, D, 0], 5, 2.6, 'marble', 'timber'),
      gable([0, D + 3.1, 0], 5, 2.4, 1, 'timber'),
      set('gold', [-3.4, D + 3.1, 0], 0.9),
      set('gold', [3.4, D + 3.1, 0], 0.9),
      set('gold', [0, D, 0], 1, 2),
    ],
  },
  {
    id: 'greekFire',
    medals: [1, 2, 4],
    blocks: () => [
      ...[-4, 0, 4].flatMap((x) => [
        ...deck(x, 0, 2.8, 2.8),
        ...crib([x, D, 0], 3, 'marble'),
        set('fire', [x, D + 1.8, 0], 1),
        block('timber', [x - 0.85, D + 2.6, 0], [0.4, 1.6, 1.8]),
        block('timber', [x + 0.85, D + 2.6, 0], [0.4, 1.6, 1.8]),
        block('timber', [x, D + 3.55, 0], [2.3, 0.3, 2]),
        set('gold', [x, D + 3.7, 0], 0.9),
      ]),
    ],
  },
  { id: 'steps', medals: [3, 5, 7], blocks: pyramid },
  { id: 'shelf', medals: [3, 6, 9], blocks: shelves },
  { id: 'twins', medals: [1, 2, 4], blocks: twins },
  { id: 'mist', medals: [1, 2, 4], blocks: gate },
  { id: 'vault', medals: [2, 4, 7], blocks: vault, powers: ['bolt'] },
  { id: 'vesta', medals: [3, 5, 7], blocks: vesta, powers: ['arrows'] },
  { id: 'aqueduct', medals: [2, 4, 7], blocks: aqueduct, powers: ['quake'] },
  { id: 'underworld', medals: [1, 3, 5], blocks: underworld, powers: ['abyss'] },
  { id: 'moonrise', medals: [2, 4, 7], blocks: moonrise, powers: ['moon'] },
  { id: 'horse', medals: [1, 3, 5], blocks: horse, powers: ['arrows'] },
  { id: 'cerberus', medals: [1, 3, 5], blocks: cerberus, powers: ['quake', 'abyss'] },
  { id: 'colossus', medals: [3, 5, 8], blocks: colossus, powers: ['bolt', 'moon'] },
  ...ROME,
];

/** What a level has that none before it had, which is what its player has to be told about. */
export function newsOf(level: number): Kind[] {
  const known = new Set<Kind>(['timber', 'gold', 'adamant']);
  for (const each of LEVELS.slice(0, level)) for (const { kind } of each.blocks()) known.add(kind);
  const kinds = nth(LEVELS, level)
    .blocks()
    .map(({ kind }) => kind);
  return [...new Set(kinds)].filter((kind) => !known.has(kind));
}

/** Gold in every bay of a long hall, some of it hard to get at. */
export const treasury = (): Block[] => [
  ...deck(0, 0, 10.4, 6),
  ...[-3.6, 3.6].flatMap((x) => [
    ...crib([x, D, 0], 6, 'marble'),
    set('gold', [x, D + 3.6, 0], 1, 2),
  ]),
  ...temple([0, D, 0], 3, 2, 'timber', 'marble'),
  ...[-0.85, 0.85].map((x) => set('gold', [x, D, 0], 0.9)),
  ...crib([0, D + 2.5, 0], 4, 'timber'),
  set('gold', [0, D + 4.9, 0], 1.1, 5),
  ...[-1.8, 1.8].map((x) => set('gold', [x, D + 2.5, 0], 0.7)),
  ...[-2.2, 2.2].map((z) => set('gold', [0, D, z], 0.8)),
  ...[-1.9, 1.9].map((x) => set('gorgon', [x, D, 2.2], 0.8)),
  set('fire', [0, D, 0], 0.7),
];

/** The hearth in the middle, and gold on everything around it. */
export const sanctuary = (): Block[] => {
  const side = [
    ...crib([3.2, D, 0], 5, 'timber'),
    set('gold', [3.2, D + 3, 0], 0.9),
    set('marble', [2.6, D, 2.6], [1, 1.6, 1]),
    set('gold', [2.6, D + 1.6, 2.6], 0.8, 2),
  ];
  const around = [side];
  for (let i = 0; i < 3; i++) around.push(quarter(nth(around, i)));
  return [
    ...deck(0, 0, 9, 9),
    ...around.flat(),
    ...crib([0, D, 0], 7, 'marble'),
    set('hearth', [0, D + 4.2, 0], [1.2, 1.1, 1.2]),
  ];
};

/** A tall crib, to be taken apart a beam at a time. */
export const stack = (): Block[] => [
  ...deck(0, 0, 3.4, 3.4),
  ...crib([0, D, 0], 11, (layer) => (layer % 3 === 2 ? 'marble' : 'timber')),
];
