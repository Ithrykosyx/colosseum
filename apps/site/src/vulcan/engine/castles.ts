import { seeded } from '@colosseum/core/random';
import { block, type Block, type Kind, type Vec } from '@/vulcan/engine/blocks';
import { crib, deck, DECK, moved, pillar, set, wall } from '@/vulcan/engine/build';
import { nth, pick } from '@/vulcan/engine/lists';

export const STUFFS = ['timber', 'marble'] as const;
export type Stuff = (typeof STUFFS)[number];

export const PLANS = 10;
/** What each side has to lose. */
export const EAGLES = 5;

/** How far each castle stands from the middle of the arena. */
export const APART = 15;

const EAGLE: Vec = [0.7, 1.1, 0.7];
const TOWERS = [
  [-3.4, 2],
  [3.4, 2],
  [-3.4, -2],
  [3.4, -2],
] as const;

/**
 * One of ten plans in timber or marble: a keep, four towers and the walls between the front two.
 * It faces south, toward the other castle.
 */
export function castle(plan: number, stuff: Stuff): Block[] {
  // With most other steps between the seeds, some of the ten come out alike.
  const random = seeded(plan * 1019 + 13);
  const other: Kind = stuff === 'timber' ? 'marble' : 'timber';
  const blocks: Block[] = [...deck(0, 0, 9.6, 6.6)];

  const heights = [pick([5, 6, 7], random), pick([3, 4], random)];
  const round = random() < 0.5;
  // Both towers of a pair are alike, so that no plan leans to one side.
  const tops = TOWERS.map(([x, z], index) => {
    const layers = nth(heights, index < 2 ? 0 : 1);
    if (index < 2 && round) {
      const drums = Math.ceil(layers / 2);
      for (let i = 0; i < drums; i++) {
        blocks.push({ ...pillar([x, DECK + i * 1.2, z], 1.2, stuff, 1.7) });
      }
      const top = DECK + drums * 1.2;
      blocks.push(block(other, [x, top + 0.15, z], [2, 0.3, 2]));
      return top + 0.3;
    }
    blocks.push(...moved(crib([0, 0, 0], layers, stuff), [x, DECK, z]));
    return DECK + layers * 0.6;
  });

  const rows = pick([1, 2, 3], random);
  const curtain = wall([0, DECK, 2.3], 4.6, rows, stuff, 0.7);
  blocks.push(...curtain);
  for (const x of [-1.6, 0, 1.6]) blocks.push(set(stuff, [x, DECK + rows * 0.9, 2.3], 0.6));

  // The keep: four posts, a floor, four more, and a roof.
  const storeys = pick([1, 2], random);
  const tall = storeys === 1 ? 2.4 : 1.7;
  const fires = pick([[0], [storeys - 1], [0, storeys - 1]], random);
  let top = DECK;
  for (let storey = 0; storey < storeys; storey++) {
    for (const x of [-1, 1]) {
      for (const z of [-1.6, 0]) blocks.push(set(stuff, [x, top, z], [0.7, tall, 0.7]));
    }
    if (fires.includes(storey)) blocks.push(set('fire', [0, top, -0.8], [0.8, 0.9, 0.8]));
    blocks.push(block(stuff, [0, top + tall + 0.2, -0.8], [2.9, 0.4, 2.5]));
    top += tall + 0.4;
  }

  blocks.push(set('eagle', [0, top, -0.8], EAGLE));
  TOWERS.forEach(([x, z], index) => blocks.push(set('eagle', [x, nth(tops, index), z], EAGLE)));
  return blocks;
}

/** The same castle for both, facing each other across the arena. */
export function duel(plan: number, stuff: Stuff): Block[] {
  const own = castle(plan, stuff);
  return [
    ...moved(own, [0, 0, -APART]).map((each) => ({ ...each, side: 0 })),
    ...own.map((each): Block => ({
      ...each,
      at: [-each.at[0], each.at[1], APART - each.at[2]],
      side: 1,
    })),
  ];
}
