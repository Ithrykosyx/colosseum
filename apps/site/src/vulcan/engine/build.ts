import { block, type Block, type Kind, type Vec } from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import { HAUNCH, KEY_FOOT } from '@/vulcan/engine/shapes';

/** Where most structures stand, high enough for what is knocked off to fall. */
export const DECK = 2.4;

/** Turns blocks a quarter around the upright through the middle. */
export const quarter = (blocks: Block[]): Block[] =>
  blocks.map((each) => ({
    ...each,
    at: [each.at[2], each.at[1], -each.at[0]],
    // A box looks the same either way, and stays straight.
    ...(each.shape === 'box'
      ? { size: [each.size[2], each.size[1], each.size[0]] }
      : { turn: each.turn + 90 }),
  }));

export const moved = (blocks: Block[], [x, y, z]: Vec): Block[] =>
  blocks.map((each) => ({ ...each, at: [each.at[0] + x, each.at[1] + y, each.at[2] + z] }));

/** A slab that nothing can break, on a pillar under each corner or a single one under a small slab. */
export function deck(x: number, z: number, width: number, depth: number, top = DECK): Block[] {
  const height = top - 0.4;
  const slab = block('adamant', [x, top - 0.2, z], [width, 0.4, depth]);
  if (height < 0.3) return [slab];
  const thick = Math.min(1.1, width * 0.5, depth * 0.5);
  const spots = (length: number) =>
    length > 3 ? [-1, 1].map((way) => way * (length / 2 - 0.8)) : [0];
  const pillars = spots(width).flatMap((dx) =>
    spots(depth).map((dz) =>
      block('adamant', [x + dx, height / 2, z + dz], [thick, height, thick], { shape: 'drum' }),
    ),
  );
  return [slab, ...pillars];
}

/** Beams laid crosswise, three to a layer. */
export function crib(at: Vec, layers: number, kind: Kind | ((layer: number) => Kind)): Block[] {
  const [x, y, z] = at;
  const thick = 0.6;
  return Array.from({ length: layers }, (_, layer) =>
    [-0.7, 0, 0.7].map((step) => {
      const across = layer % 2 === 1;
      return block(
        typeof kind === 'function' ? kind(layer) : kind,
        [x + (across ? step : 0), y + thick * (layer + 0.5), z + (across ? 0 : step)],
        across ? [0.7, thick, 2.1] : [2.1, thick, 0.7],
      );
    }),
  ).flat();
}

/** Courses of blocks along x, each laid over the joints of the one below. */
export function wall(at: Vec, length: number, rows: number, kind: Kind, depth = 0.8): Block[] {
  const [x, y, z] = at;
  const blocks: Block[] = [];
  for (let row = 0; row < rows; row++) {
    const cuts = [0];
    for (let cut = row % 2 ? 0.75 : 1.5; cut < length - 0.4; cut += 1.5) cuts.push(cut);
    cuts.push(length);
    for (let i = 1; i < cuts.length; i++) {
      const [start, end] = [nth(cuts, i - 1), nth(cuts, i)];
      blocks.push(
        block(
          kind,
          [x - length / 2 + (start + end) / 2, y + (row + 0.5) * 0.9, z],
          [end - start, 0.9, depth],
        ),
      );
    }
  }
  return blocks;
}

export const pillar = (at: Vec, height: number, kind: Kind, thick = 0.8): Block =>
  block(kind, [at[0], at[1] + height / 2, at[2]], [thick, height, thick], { shape: 'drum' });

/** Something set down with its foot at a height. */
export function set(kind: Kind, at: Vec, size: Vec | number = 0.9, worth = 1): Block {
  const [w, h, d] = typeof size === 'number' ? [size, size, size] : size;
  return block(kind, [at[0], at[1] + h / 2, at[2]], [w, h, d], {
    worth,
    shape: kind === 'fire' ? 'vase' : kind === 'hearth' ? 'brazier' : 'box',
  });
}

/** Two rows of columns under a slab for each pair of bays, and a gable. Its floor is `at`. */
export function temple(at: Vec, columns: number, height: number, kind: Kind, roof: Kind): Block[] {
  const [x, y, z] = at;
  const span = 1.7;
  const width = (columns - 1) * span;
  const blocks: Block[] = [];
  for (let i = 0; i < columns; i++) {
    for (const side of [-1, 1]) {
      blocks.push(pillar([x - width / 2 + i * span, y, z + side * 1.1], height, kind));
    }
    blocks.push(block(roof, [x - width / 2 + i * span, y + height + 0.25, z], [span, 0.5, 3.2]));
  }
  return blocks;
}

/** A gable lying along x on top of something. */
export function gable(at: Vec, length: number, depth: number, height: number, kind: Kind): Block {
  return {
    ...block(kind, [at[0], at[1] + height / 2, at[2]], [depth, height, length], { shape: 'wedge' }),
    turn: 90,
  };
}

/** Two halves of an arch over a gap, with a keystone between them. `at` is the foot of its middle. */
export function arch(at: Vec, span: number, height: number, depth: number, kind: Kind): Block[] {
  const [x, y, z] = at;
  const half = span / 2.36;
  const key = (half * (HAUNCH.slope * 2)) / (1 - KEY_FOOT);
  const tall = height * HAUNCH.seat;
  const size: Vec = [half, height, depth];
  return [
    block(kind, [x - (span - half) / 2, y + height / 2, z], size, { shape: 'haunch' }),
    block(kind, [x + (span - half) / 2, y + height / 2, z], size, { shape: 'haunch', turn: 180 }),
    block('keystone', [x, y + height - tall / 2, z], [key, tall, depth], { shape: 'key' }),
  ];
}
