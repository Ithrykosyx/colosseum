import { shareOf } from '@/vulcan/engine/shapes';

/** East, up and south, in meters. */
export type Vec = readonly [x: number, y: number, z: number];

export const KINDS = [
  'timber',
  'marble',
  'iron',
  'concrete',
  'bronze',
  'keystone',
  'fire',
  'gold',
  'laurel',
  'gorgon',
  'mist',
  'eagle',
  'hearth',
  'adamant',
] as const;
export type Kind = (typeof KINDS)[number];

/** A haunch is one half of an arch, and a key is the stone between the two. */
export type Shape = 'box' | 'drum' | 'wedge' | 'haunch' | 'key' | 'dome' | 'vase' | 'brazier';

export interface Block {
  kind: Kind;
  shape: Shape;
  /** Its middle. */
  at: Vec;
  size: Vec;
  /** Degrees around the upright. */
  turn: number;
  /** What gold is worth, and what a gorgon costs. */
  worth: number;
  /** Whose castle it belongs to, in a duel. */
  side: number;
}

interface Matter {
  density: number;
  /** The blow, per square root of its volume, that breaks it or sets it off. */
  toughness: number;
  friction: number;
}

/** What each block is made of. Timber gives way to a fair blow and marble only to a hard one. */
export const MATTER: Record<Kind, Matter> = {
  timber: { density: 0.55, toughness: 17, friction: 0.85 },
  marble: { density: 1.5, toughness: 52, friction: 0.9 },
  iron: { density: 3.2, toughness: Infinity, friction: 0.7 },
  concrete: { density: 1.8, toughness: 44, friction: 0.95 },
  bronze: { density: 2.6, toughness: Infinity, friction: 0.75 },
  keystone: { density: 1.5, toughness: 30, friction: 0.9 },
  fire: { density: 0.7, toughness: 9, friction: 0.8 },
  gold: { density: 0.8, toughness: 24, friction: 0.8 },
  laurel: { density: 0.6, toughness: 18, friction: 0.8 },
  gorgon: { density: 1, toughness: Infinity, friction: 0.8 },
  mist: { density: 0.5, toughness: 0, friction: 0.9 },
  eagle: { density: 1.2, toughness: Infinity, friction: 0.9 },
  hearth: { density: 1.2, toughness: Infinity, friction: 0.9 },
  adamant: { density: 1, toughness: Infinity, friction: 1 },
};

export function volumeOf({ shape, size: [w, h, d] }: Pick<Block, 'shape' | 'size'>): number {
  return w * h * d * shareOf(shape);
}

/** Gold worth more is heavier, up to a point, and so harder to bring down. */
export function densityOf({ kind, worth }: Pick<Block, 'kind' | 'worth'>): number {
  return MATTER[kind].density * (kind === 'gold' ? 0.8 + Math.min(worth, 6) * 0.2 : 1);
}

export const toughnessOf = (block: Block) =>
  MATTER[block.kind].toughness * Math.sqrt(volumeOf(block));

type Extra = Partial<Pick<Block, 'shape' | 'turn' | 'worth' | 'side'>>;

export function block(kind: Kind, at: Vec, size: Vec, extra: Extra = {}): Block {
  return { kind, at, size, shape: 'box', turn: 0, worth: 1, side: 0, ...extra };
}

/** The lowest that anything stands. Below it, a block has fallen. */
export function deckOf(blocks: readonly Block[]): number {
  const standing = blocks.filter(({ kind }) => kind !== 'adamant');
  return Math.min(...standing.map(({ at, size }) => at[1] - size[1] / 2));
}

/**
 * The height that everything above is easier to topple and everything below harder. It is where the
 * weight is balanced when a level begins, and does not move as blocks fall.
 */
export function heartOf(blocks: readonly Block[]): number {
  let weight = 0;
  let moment = 0;
  for (const each of blocks) {
    if (each.kind === 'adamant') continue;
    const own = densityOf(each) * volumeOf(each);
    weight += own;
    moment += own * each.at[1];
  }
  return weight ? moment / weight : 0;
}
