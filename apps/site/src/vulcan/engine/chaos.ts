import { between, seeded, type Random } from '@colosseum/core/random';
import { Arena } from '@/vulcan/engine/arena';
import { block, type Block, type Kind, type Vec } from '@/vulcan/engine/blocks';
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
import { nth, pick } from '@/vulcan/engine/lists';
import type { Medals } from '@/vulcan/engine/match';
import { POWERS, type Power } from '@/vulcan/engine/weapons';

export const HARDNESSES = ['ember', 'flame', 'inferno'] as const;
export type Hardness = (typeof HARDNESSES)[number];

export interface Chaos {
  blocks: Block[];
  medals: Medals;
  powers: Power[];
}

interface Mix {
  towers: readonly [least: number, most: number];
  /** How likely a part is marble instead of timber, and then iron. */
  marble: number;
  iron: number;
  /** How much of the marble is concrete instead, and of the iron bronze. */
  roman: number;
  gorgons: number;
  fires: number;
  mist: number;
  powers: number;
  /** Throws for each piece of gold, for the last medal. */
  ease: number;
}

const MIXES: Record<Hardness, Mix> = {
  ember: {
    towers: [1, 2],
    marble: 0.2,
    iron: 0,
    roman: 0,
    gorgons: 0,
    fires: 0.8,
    mist: 0.1,
    powers: 1,
    ease: 1.7,
  },
  flame: {
    towers: [2, 3],
    marble: 0.5,
    iron: 0.06,
    roman: 0.25,
    gorgons: 0.35,
    fires: 0.6,
    mist: 0.2,
    powers: 1,
    ease: 1.5,
  },
  inferno: {
    towers: [3, 4],
    marble: 0.75,
    iron: 0.15,
    roman: 0.4,
    gorgons: 0.7,
    fires: 0.45,
    mist: 0.2,
    powers: 2,
    ease: 1.4,
  },
};

/** A part of a tower: what it is made of, and how high whatever stands on it stands. */
interface Part {
  blocks: Block[];
  height: number;
  /** Where something small fits inside it. */
  rooms: Vec[];
}

type Maker = (random: Random, main: Kind, other: Kind) => Part;

const slab = (y: number, kind: Kind): Block => block(kind, [0, y + 0.2, 0], [3, 0.4, 3]);

/** Each fits on a square of three meters and carries another of them. */
const PARTS: readonly Maker[] = [
  (random, main, other) => {
    const layers = 2 + Math.floor(random() * 4);
    return {
      blocks: crib([0, 0, 0], layers, (layer) => (layer % 3 === 2 ? other : main)),
      height: layers * 0.6,
      rooms: [],
    };
  },
  (random, main, other) => {
    const tall = between(random, 1.5, 2.6);
    const posts = [-1.05, 1.05].flatMap((x) =>
      [-1.05, 1.05].map((z) => pillar([x, 0, z], tall, main)),
    );
    return { blocks: [...posts, slab(tall, other)], height: tall + 0.4, rooms: [[0, 0, 0]] };
  },
  (random, main, other) => {
    const rows = 1 + Math.floor(random() * 3);
    const walls = [-1.05, 1.05].flatMap((z) => wall([0, 0, z], 3, rows, main));
    return {
      blocks: [...walls, slab(rows * 0.9, other)],
      height: rows * 0.9 + 0.4,
      rooms: [[0, 0, 0]],
    };
  },
  (_, main, other) => ({
    blocks: [...temple([0, 0, 0], 2, 1.8, main, other)],
    height: 2.3,
    rooms: [[0, 0, 0]],
  }),
  (random, main) => {
    const drums = 1 + Math.floor(random() * 3);
    return {
      blocks: Array.from({ length: drums }, (_, i) => pillar([0, i, 0], 1, main, 2.1)),
      height: drums,
      rooms: [],
    };
  },
  (_, main, other) => ({
    blocks: [-0.75, 0.75].flatMap((x) =>
      [-0.75, 0.75].map((z) => set(x * z > 0 ? main : other, [x, 0, z], [1.5, 1.2, 1.5])),
    ),
    height: 1.2,
    rooms: [],
  }),
];

/** Where towers stand, by how many there are besides the first. */
const PLACES: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0]],
  [
    [-3, 0],
    [3, 0],
  ],
  [
    [-3.6, 1.4],
    [3.6, 1.4],
    [0, -3.2],
  ],
  [
    [-3.2, 3.2],
    [3.2, 3.2],
    [-3.2, -3.2],
    [3.2, -3.2],
  ],
];

function tower(random: Random, mix: Mix, isLast: boolean): { blocks: Block[]; height: number } {
  const stuff = (): Kind => {
    const isRoman = random() < mix.roman;
    if (random() < mix.iron) return isRoman ? 'bronze' : 'iron';
    if (random() < mix.marble) return isRoman ? 'concrete' : 'marble';
    return 'timber';
  };
  const blocks: Block[] = [];
  let height = 0;
  const parts = 2 + Math.floor(random() * 2);
  for (let i = 0; i < parts; i++) {
    const part = pick(PARTS, random)(random, stuff(), stuff());
    const turned = random() < 0.5 ? quarter(part.blocks) : part.blocks;
    blocks.push(...moved(turned, [0, height, 0]));
    for (const [x, y, z] of part.rooms) {
      const inside = random();
      const kind: Kind =
        inside < mix.fires * 0.5
          ? 'fire'
          : inside < 0.55
            ? 'gold'
            : inside < 0.55 + mix.gorgons * 0.3
              ? 'gorgon'
              : 'mist';
      if (kind !== 'mist' || random() < mix.mist * 2) {
        blocks.push(set(kind, [x, height + y, z], 0.75));
      }
    }
    height += part.height;
  }
  const crown = 1 + Math.floor(random() * 3);
  if (random() < mix.gorgons * 0.6) {
    blocks.push(set('gold', [-0.6, height, 0], 0.8, crown), set('gorgon', [0.6, height, 0], 0.8));
  } else if (random() < 0.3 && !isLast) blocks.push(gable([0, height, 0], 2, 1.8, 0.9, 'timber'));
  else blocks.push(set('gold', [0, height, 0], 0.8 + crown * 0.1, crown));
  return { blocks, height };
}

function draft(random: Random, mix: Mix): Block[] {
  const count = mix.towers[0] + Math.floor(random() * (mix.towers[1] - mix.towers[0] + 1));
  return nth(PLACES, count - 1).flatMap(([x, z], index) => {
    const top = count > 1 ? DECK + Math.floor(random() * 3) * 0.7 : DECK;
    return [
      ...deck(x, z, 3.8, 3.8, top),
      ...moved(tower(random, mix, index === count - 1).blocks, [x, top, z]),
    ];
  });
}

/** Whether nothing shifts when every block is left to find its own balance. */
export function holds(blocks: readonly Block[]): boolean {
  const arena = new Arena(blocks, true);
  let happened = 0;
  for (let tick = 0; tick < 200; tick++) happened += arena.step().length;
  const shift = Math.max(
    ...arena.pieces.map(({ at, block: { at: home } }) =>
      Math.hypot(at[0] - home[0], at[1] - home[1], at[2] - home[2]),
    ),
  );
  arena.dispose();
  return !happened && shift < 0.12;
}

/** What a level might look like, to be drawn and not played: nobody has checked that it stands. */
export const sketch = (seed: number, hardness: Hardness): Block[] =>
  draft(seeded(seed), MIXES[hardness]);

/** A level nobody has seen. The same seed always gives the same one, and it always stands. */
export function forge(seed: number, hardness: Hardness): Chaos {
  const mix = MIXES[hardness];
  const random = seeded(seed);
  let blocks = draft(random, mix);
  while (!holds(blocks)) blocks = draft(random, mix);
  const gold = blocks.filter(({ kind }) => kind === 'gold').length;
  const last = Math.max(3, Math.ceil(gold * mix.ease) + 1);
  const first = Math.max(1, Math.round(last * 0.45));
  return {
    blocks,
    medals: [first, Math.max(first + 1, Math.round(last * 0.7)), last],
    powers: [...POWERS].sort(() => random() - 0.5).slice(0, mix.powers),
  };
}
