import { block, type Block, type Vec } from '@/vulcan/engine/blocks';
import { arch, crib, deck, DECK, moved, pillar, set, wall } from '@/vulcan/engine/build';
import type { Level } from '@/vulcan/engine/levels';

const D = DECK;

/** Places around a middle, the first of them half a step from the south. */
const around = (count: number, radius: number, shift = 0.5): (readonly [number, number])[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = ((i + shift) / count) * Math.PI * 2;
    return [Math.sin(angle) * radius, Math.cos(angle) * radius] as const;
  });

/** Flats over flats, as most of Rome lived. */
function insula(): Block[] {
  const blocks = deck(0, 0, 7.4, 4);
  for (let storey = 0; storey < 3; storey++) {
    const y = D + storey * 2;
    for (const x of [-2.6, 0, 2.6]) {
      blocks.push(set(storey === 1 ? 'timber' : 'concrete', [x, y, 0], [0.8, 1.6, 2]));
    }
    for (const x of [-1.6, 1.6]) blocks.push(set('timber', [x, y + 1.6, 0], [3.2, 0.4, 2.6]));
    blocks.push(set('gold', [storey % 2 ? -1.3 : 1.3, y, 0], 0.8));
  }
  blocks.push(set('gold', [0, D + 6, 0], 1, 2));
  return blocks;
}

function archway(): Block[] {
  const blocks = deck(0, 0, 8, 3.4);
  for (const x of [-2.2, 2.2]) {
    blocks.push(set('concrete', [x, D, 0], [1.4, 1.5, 1.8]));
    blocks.push(set('marble', [x, D + 1.5, 0], [1.4, 1.3, 1.8]));
  }
  blocks.push(...arch([0, D + 2.8, 0], 5.8, 1.7, 1.8, 'marble'));
  blocks.push(set('timber', [0, D + 4.5, 0], [6, 0.4, 2]));
  blocks.push(set('gold', [0, D + 4.9, 0], 1.1, 3));
  for (const x of [-2.2, 2.2]) blocks.push(set('gold', [x, D + 4.9, 0], 0.8));
  return blocks;
}

/** Shields on every side and none above. */
function testudo(): Block[] {
  const blocks = deck(0, 0, 6.4, 6.4);
  for (const side of [-1, 1]) {
    for (const x of [-1.2, 1.2]) {
      blocks.push(set('bronze', [x, D, side * 2.4], [2.3, 1.6, 0.5]));
      blocks.push(set('bronze', [side * 2.7, D, x * 0.9], [0.5, 1.6, 1.9]));
    }
  }
  blocks.push(...crib([0, D, 0], 4, 'timber'));
  blocks.push(set('gold', [0, D + 2.4, 0], 1, 3));
  for (const [x, z] of around(2, 1.75, 0.375)) blocks.push(set('gold', [x, D, z], 0.6));
  return blocks;
}

/** Gold between walls that stand one behind another. */
function ranks(): Block[] {
  const blocks = deck(0, 0, 5, 9);
  for (const z of [-3.6, -1.2, 1.2, 3.6]) {
    blocks.push(...moved(wall([0, 0, 0], 4, 3, 'marble', 0.6), [0, D, z]));
  }
  for (const z of [-2.4, 0, 2.4]) {
    blocks.push(set('marble', [0, D, z], [1.4, 0.8, 1.2]));
    blocks.push(set('gold', [0, D + 0.8, z], 0.9, z ? 1 : 2));
  }
  return blocks;
}

function triumph(): Block[] {
  const blocks = deck(0, 0, 9.4, 3.4);
  for (const x of [-3.4, 3.4]) {
    blocks.push(...moved(wall([0, 0, 0], 1.8, 3, 'concrete', 2), [x, D, 0]));
    blocks.push(set('laurel', [x, D + 4.9, 0], 0.9));
  }
  blocks.push(...arch([0, D + 2.7, 0], 8.6, 1.8, 2, 'concrete'));
  for (const x of [-2.2, 2.2]) blocks.push(set('timber', [x, D + 4.5, 0], [4.4, 0.4, 2.2]));
  // The attic, with its writing and its chariot.
  for (const x of [-1.7, 0, 1.7]) blocks.push(set('marble', [x, D + 4.9, 0], [1.6, 1.3, 1.5]));
  blocks.push(set('gold', [0, D + 6.2, 0], 1.1, 5));
  for (const x of [-1.7, 1.7]) blocks.push(set('gold', [x, D + 6.2, 0], 0.8));
  return blocks;
}

/** Money lying about at Juno Moneta, behind screens that throw hammers back. */
function mint(): Block[] {
  const blocks = deck(0, 0, 10, 7);
  const heights = [1.2, 2.4, 3.6, 2.4, 1.2];
  heights.forEach((height, i) => {
    const x = (i - 2) * 2.1;
    blocks.push(pillar([x, D, -1.2], height, 'marble', 1.1));
    blocks.push(set('gold', [x, D + height, -1.2], 0.8, i === 2 ? 3 : 1));
  });
  for (const x of [-2.1, 0, 2.1]) {
    blocks.push(set('bronze', [x, D, 1.4], [1.9, 2.6, 0.6]));
    blocks.push(set('gold', [x, D, 0.2], 0.7));
  }
  return blocks;
}

/** Warm floors stand on many little posts, and all of the bath stands on the floor. */
function baths(): Block[] {
  const blocks = deck(0, 0, 8, 5.4);
  for (const x of [-3, -1.5, 0, 1.5, 3]) {
    for (const z of [-1.6, 0, 1.6]) blocks.push(set('timber', [x, D, z], [0.8, 1.1, 0.8]));
  }
  for (const x of [-1.85, 1.85]) blocks.push(set('timber', [x, D + 1.1, 0], [3.7, 0.4, 4.4]));
  for (const x of [-3.1, 3.1]) {
    for (const z of [-1.4, 1.4]) blocks.push(set('concrete', [x, D + 1.5, z], [1, 2.2, 1.2]));
    blocks.push(set('timber', [x, D + 3.7, 0], [1.2, 0.4, 4.2]));
    blocks.push(set('gold', [x, D + 4.1, 0], 0.9));
  }
  for (const x of [-1.2, 1.2]) blocks.push(set('gold', [x, D + 1.5, 0], 0.9, 2));
  blocks.push(set('laurel', [0, D + 1.5, 1.4], 0.8));
  return blocks;
}

/** Built to keep thieves out: iron all around, which only frost makes brittle. */
function granary(): Block[] {
  const blocks = deck(0, 0, 7, 5.6);
  for (let shelf = 0; shelf < 2; shelf++) {
    const y = D + shelf * 2.1;
    for (const x of [-2.4, 0, 2.4]) {
      for (const z of [-1.5, 1.5]) blocks.push(set('iron', [x, y, z], [1, 1.7, 0.9]));
    }
    for (const z of [-1.2, 1.2]) blocks.push(set('iron', [0, y + 1.7, z], [6, 0.4, 2.3]));
    for (const x of [-1.2, 1.2]) blocks.push(set('gold', [x, y, 0], 0.9, shelf + 1));
  }
  for (const x of [-1.6, 1.6]) blocks.push(set('gold', [x, D + 4.2, 0], 0.8));
  return blocks;
}

/** A square, a round and a fire on top, like the one at Alexandria. */
function lighthouse(): Block[] {
  const blocks = deck(0, 0, 5, 5);
  for (let row = 0; row < 3; row++) {
    for (const x of [-0.95, 0.95]) {
      for (const z of [-0.95, 0.95]) {
        blocks.push(set(row === 1 ? 'marble' : 'concrete', [x, D + row * 1.3, z], [1.9, 1.3, 1.9]));
      }
    }
  }
  blocks.push(set('timber', [0, D + 3.9, 0], [4.2, 0.4, 4.2]));
  for (let drum = 0; drum < 2; drum++) {
    blocks.push(pillar([0, D + 4.3 + drum * 1.3, 0], 1.3, 'marble', 2));
  }
  blocks.push(set('timber', [0, D + 6.9, 0], [2.4, 0.3, 2.4]));
  blocks.push(set('fire', [0, D + 7.2, 0], 1.1));
  for (const [x, z] of around(4, 2.1)) blocks.push(set('gold', [x, D + 4.3, z], 0.8));
  for (const [x, z] of around(2, 0.95, 0.25)) blocks.push(set('gold', [x, D + 7.2, z], 0.5, 2));
  return blocks;
}

/** Three arches, each leaning on the next. */
function bridge(): Block[] {
  const blocks: Block[] = [];
  const piers = [-6.6, -2.2, 2.2, 6.6];
  for (const x of piers) {
    blocks.push(...deck(x, 0, 2.2, 3));
    blocks.push(set('concrete', [x, D, 0], [1.8, 1.6, 2]));
  }
  for (const x of [-4.4, 0, 4.4]) {
    blocks.push(...arch([x, D + 1.6, 0], 4.4, 1.6, 2, 'marble'));
    blocks.push(set('timber', [x, D + 3.2, 0], [4.4, 0.4, 2.2]));
    blocks.push(set('gold', [x, D + 3.6, 0], 0.9, x ? 1 : 3));
  }
  for (const x of [-2.2, 2.2]) {
    blocks.push(set('marble', [x, D + 3.6, 0], [1, 1.2, 1]), set('laurel', [x, D + 4.8, 0], 0.8));
  }
  return blocks;
}

/**
 * Two rows of stalls along a street, shut at the back and with a gorgon at each counter. Feathers
 * only strike what shuts a stall, so it has to be opened before they are any use.
 */
function market(): Block[] {
  const blocks = deck(0, 0, 7, 7.6);
  for (const row of [-1, 1]) {
    const z = row * 2.1;
    for (const x of [-1.6, 1.6]) {
      for (const side of [-1, 1]) {
        blocks.push(set('marble', [x + side * 0.85, D, z], [0.6, 1.7, 1.9]));
      }
      blocks.push(set('timber', [x, D, z + row * 1.1], [2.3, 1.7, 0.2]));
      blocks.push(set('timber', [x, D + 1.7, z + row * 0.1], [2.5, 0.3, 2.4]));
      blocks.push(set('gold', [x, D, z + row * 0.5], 0.8));
      blocks.push(set('gorgon', [x, D, z - row * 0.5], 0.8));
    }
    blocks.push(set('gold', [row * 1.6, D + 2, z], 0.9, 2));
  }
  return blocks;
}

/** One tall column with the emperor on top of it, worth more than all of his guards. */
function column(): Block[] {
  const blocks = deck(0, 0, 6.4, 6.4);
  for (const x of [-1, 1]) blocks.push(set('concrete', [x, D, 0], [2, 1.6, 4]));
  for (let drum = 0; drum < 6; drum++) {
    blocks.push(pillar([0, D + 1.6 + drum * 1.2, 0], 1.2, 'marble', 1.9));
  }
  blocks.push(set('marble', [0, D + 8.8, 0], [2.4, 0.4, 2.4]));
  blocks.push(set('gold', [0, D + 9.2, 0], 1.3, 10));
  for (const [x, z] of around(4, 3.5)) {
    blocks.push(set('bronze', [x, D, z], [0.9, 1, 0.9]), set('gold', [x, D + 1, z], 0.7));
  }
  return blocks;
}

function pantheon(): Block[] {
  const blocks = deck(0, 0, 8, 8);
  // One of the eight is left out, to be the door.
  const places = around(8, 2.9).slice(1);
  for (const [x, z] of places) {
    blocks.push(
      pillar([x, D, z], 1.5, 'concrete', 1.3),
      pillar([x, D + 1.5, z], 1.5, 'marble', 1.3),
    );
  }
  for (const x of [-2.4, 0, 2.4]) blocks.push(set('timber', [x, D + 3, 0], [2.4, 0.5, 6.4]));
  blocks.push(block('concrete', [0, D + 4.5, 0], [5.6, 2, 5.6], { shape: 'dome' }));
  for (const [x, z] of around(4, 1.32)) blocks.push(set('gold', [x, D, z], 0.8));
  blocks.push(set('gold', [0, D, 0], 1, 5));
  return blocks;
}

/** The long barrier that chariots turn around, with an obelisk brought from Egypt. */
function circus(): Block[] {
  const blocks = deck(0, 0, 15, 3.4);
  for (const x of [-5.4, -1.8, 1.8, 5.4]) blocks.push(set('concrete', [x, D, 0], [3.6, 1, 2]));
  for (let part = 0; part < 4; part++) {
    const thick = 1.3 - part * 0.12;
    blocks.push(set('marble', [0, D + 1 + part * 1.4, 0], [thick, 1.4, thick]));
  }
  blocks.push(set('gold', [0, D + 6.6, 0], 0.8, 5));
  for (const side of [-1, 1]) {
    for (const z of [-0.6, 0, 0.6]) {
      blocks.push(pillar([side * (z ? 6.3 : 5.5), D + 1, z], 1.9, 'timber', 0.6));
    }
    blocks.push(set('timber', [side * 6, D + 2.9, 0], [1.7, 0.3, 1.9]));
    blocks.push(set('gold', [side * 6, D + 3.2, 0], 0.9, 2));
    blocks.push(set('bronze', [side * 3.6, D + 1, 0], [1.6, 1.5, 0.6]));
    blocks.push(set('laurel', [side * 3.6, D + 2.5, 0], 0.8));
    blocks.push(set('gorgon', [side * 1.7, D + 1, 0], 0.8));
    for (const z of [-1.35, 1.35]) blocks.push(set('gold', [side * 3.6, D, z], 0.6));
  }
  return blocks;
}

/** Where all of this began. */
function amphitheater(): Block[] {
  const blocks = deck(0, 0, 12.4, 12.4);
  const count = 10;
  const radius = 4.9;
  const width = 2 * radius * Math.tan(Math.PI / count);
  for (let tier = 0; tier < 2; tier++) {
    const y = D + tier * 2.3;
    around(count, radius, 0).forEach(([x, z], i) => {
      blocks.push(pillar([x, y, z], 1.8, tier ? 'marble' : 'concrete', 1.2));
      const turn = ((i + 0.5) / count) * 360;
      const angle = (turn * Math.PI) / 180;
      const at: Vec = [Math.sin(angle) * radius, y + 2.05, Math.cos(angle) * radius];
      blocks.push(block(tier ? 'timber' : 'marble', at, [width * 0.86, 0.5, 1.1], { turn }));
    });
  }
  for (const [x, z] of around(5, radius)) blocks.push(set('gold', [x, D + 4.6, z], 0.8));
  blocks.push(...crib([0, D, 0], 5, 'timber'), set('gold', [0, D + 3, 0], 1.2, 10));
  for (const [x, z] of around(4, 2.4)) blocks.push(set('fire', [x, D, z], 0.8));
  // More gold than one flight of feathers can take.
  for (const x of [-5.4, 5.4]) {
    for (const z of [-5.4, 5.4]) blocks.push(set('gold', [x, D, z], 0.8));
  }
  return blocks;
}

/** The second chapter, built with arches, concrete and bronze. */
export const ROME: readonly Level[] = [
  { id: 'insula', medals: [3, 5, 7], blocks: insula },
  { id: 'archway', medals: [1, 3, 6], blocks: archway },
  { id: 'testudo', medals: [3, 7, 11], blocks: testudo },
  { id: 'ranks', medals: [1, 5, 8], blocks: ranks, powers: ['spear'] },
  { id: 'triumph', medals: [1, 3, 5], blocks: triumph },
  { id: 'mint', medals: [3, 5, 8], blocks: mint, powers: ['feathers'] },
  { id: 'baths', medals: [2, 4, 6], blocks: baths, powers: ['ember'] },
  { id: 'granary', medals: [4, 9, 13], blocks: granary, powers: ['winter'] },
  { id: 'lighthouse', medals: [3, 5, 8], blocks: lighthouse, powers: ['ember'] },
  { id: 'bridge', medals: [1, 3, 5], blocks: bridge, powers: ['winter'] },
  { id: 'market', medals: [4, 6, 9], blocks: market, powers: ['feathers'] },
  { id: 'column', medals: [3, 6, 9], blocks: column, powers: ['spear'] },
  { id: 'pantheon', medals: [3, 7, 10], blocks: pantheon, powers: ['winter', 'spear'] },
  { id: 'circus', medals: [2, 4, 6], blocks: circus, powers: ['feathers', 'ember'] },
  {
    id: 'amphitheater',
    medals: [4, 6, 9],
    blocks: amphitheater,
    powers: ['spear', 'feathers', 'ember', 'winter', 'moon'],
  },
];
