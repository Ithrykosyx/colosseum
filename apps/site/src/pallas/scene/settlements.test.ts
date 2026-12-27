import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { Board } from '@/pallas/engine/board';
import { cornerKey, cornerPlace, edgeKey, hexAt, neighbour, type Hex } from '@/pallas/engine/hex';
import { LANDS, type Land, type Tile } from '@/pallas/engine/tiles';
import { crownOf, FLOOR, looksOf, settlement, WALLS, type Looks } from '@/pallas/scene/settlements';

const HERE = { q: 0, r: 0 };
const tile = (hex: Hex, lands: Land[]): Tile => ({ ...hex, lands, temple: null, number: 5 });
const MIXED: Land[] = ['farm', 'quarry', 'quarry', 'quarry', 'quarry', 'forest'];
const PLAIN: Land[] = MIXED.map(() => 'pasture');
const [corner, up, right] = [cornerKey(HERE, 0), neighbour(HERE, 5), neighbour(HERE, 0)];
const [here, above, beside] = [tile(HERE, MIXED), tile(up, PLAIN), tile(right, MIXED)];
const looks = (tiles: Tile[], roads: Record<string, number> = {}) =>
  looksOf(new Board(tiles), { roads }, corner, 0);
const count = ({ slots }: Looks) => slots.filter(Boolean).length;

/** The highest floor over a point, or null if there is none. */
function floorAt(shape: BufferGeometry, x: number, z: number): number | null {
  const position = shape.getAttribute('position');
  let top: number | null = null;
  for (let first = 0; first < position.count; first += 3) {
    const [a, b, c] = [0, 1, 2].map((each) => ({
      x: position.getX(first + each) - x,
      y: position.getY(first + each),
      z: position.getZ(first + each) - z,
    }));
    if (
      !a ||
      !b ||
      !c ||
      Math.abs(a.y - FLOOR) + Math.abs(b.y - FLOOR) + Math.abs(c.y - FLOOR) > 1e-4
    ) {
      continue;
    }
    const turns = [a.x * b.z - b.x * a.z, b.x * c.z - c.x * b.z, c.x * a.z - a.x * c.z];
    if (turns.every((each) => each >= -1e-9) || turns.every((each) => each <= 1e-9)) top = FLOOR;
  }
  return top;
}
const all = [
  [false, WALLS.town],
  [true, WALLS.city],
] as const;

it('stands only on the tiles that are there, and never on a lake', () => {
  expect(count(looks([here]))).toBe(1);
  expect(count(looks([here, above]))).toBe(2);
  expect(count(looks([here, above, beside]))).toBe(3);
  expect(count(looks([here, above, tile(right, [])]))).toBe(2);
});

it('puts each quarter on the land that it is built for', () => {
  const tiles = [here, above, beside];
  const { x, y } = cornerPlace(corner);
  const { slots, turn } = looks(tiles);
  slots.forEach((lands, slot) =>
    lands?.forEach((land, plot) => {
      const angle = turn + (slot * 2 * Math.PI) / 3 + (plot === 0 ? -0.5 : 0.5);
      const { hex, side } = hexAt({ x: x + Math.sin(angle) * 0.2, y: y + Math.cos(angle) * 0.2 });
      expect(tiles.find(({ q, r }) => q === hex.q && r === hex.r)?.lands[side]).toBe(land);
    }),
  );
});

it('has the sign of its owner in the middle, or on land where it is cut off', () => {
  const { x, y } = cornerPlace(corner);
  for (const isCity of [false, true]) {
    const middle = crownOf(looks([here, above, beside]), isCity, 0);
    expect(Math.hypot(middle.x, middle.z)).toBeCloseTo(0);
    for (const tiles of [[here], [above], [here, above], [above, beside]]) {
      const crown = crownOf(looks(tiles), isCity, 0);
      const { hex } = hexAt({ x: x + crown.x, y: y + crown.z });
      expect(tiles.some(({ q, r }) => q === hex.q && r === hex.r)).toBe(true);
    }
  }
});

it('knows on which sides the roads of its owner arrive', () => {
  const roads = { [edgeKey(HERE, 0)]: 0, [edgeKey(HERE, 5)]: 1 };
  expect(looks([here, above, beside], roads).roads.filter(Boolean)).toHaveLength(1);
});

it.each(all)('is a single unit when all three tiles are there (city: %s)', (isCity, wide) => {
  for (const arriving of [false, true]) {
    const roads = [arriving, arriving, arriving];
    const full = looks([here, above, beside]);
    const shape = settlement({ ...full, roads }, isCity, 0);
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 36) {
      for (const far of [0.02, 0.4, 0.7, 0.98]) {
        const [x, z] = [Math.sin(angle) * wide * far, Math.cos(angle) * wide * far];
        expect(floorAt(shape, x, z)).toBe(FLOOR);
      }
    }
  }
});

const pairs = LANDS.flatMap((one) => LANDS.map((other) => [one, other] as const));
it.each([0, 1, 2, 3])(
  'hangs nothing over the shore, or over a road along it, at stage %i',
  (stage) => {
    for (const isCity of [false, true]) {
      for (const lands of pairs) {
        for (const isRoad of [false, true]) {
          const roads = [isRoad, false, isRoad];
          const shape = settlement({ slots: [lands, null, null], roads }, isCity, stage);
          const position = shape.getAttribute('position');
          for (let index = 0; index < position.count; index++) {
            const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
            /** From the nearer of the two edges of its tile. */
            const inside = z * Math.sin(Math.PI / 3) - Math.abs(x) / 2;
            // Land ends a little inside its edge, and this is half of a road with its curbs.
            expect(inside).toBeGreaterThan(isRoad && y <= FLOOR + 1e-4 ? 0.064 : 0.022);
          }
        }
      }
    }
  },
);

it('builds another city for every land', () => {
  const shapes = LANDS.map((land) => {
    const slots = [[land, land], null, null] as const;
    const shape = settlement({ slots, roads: [false, false, false] }, true, 1);
    return Array.from(shape.getAttribute('position').array).join();
  });
  expect(new Set(shapes).size).toBe(LANDS.length);
});
