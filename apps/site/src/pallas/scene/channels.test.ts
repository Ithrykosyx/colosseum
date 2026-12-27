import { expect, it } from 'vitest';
import { boardOf, tileOf } from '@/pallas/engine/board';
import { choose } from '@/pallas/engine/bot';
import { newGame, play } from '@/pallas/engine/game';
import { centreOf, hexAt, hexKey } from '@/pallas/engine/hex';
import { PATRONS, type Game } from '@/pallas/engine/state';
import { channelsOf } from '@/pallas/engine/war';
import { alongWay, offLane, routesOf } from '@/pallas/scene/channels';

function allLaid(seed: number): Game {
  const players = PATRONS.slice(0, 3).map((patron) => ({ patron, bot: true }));
  let game = newGame({ players, length: 'short', mode: 'standard', seed });
  while (game.war === null) {
    const action = choose(game);
    const next = action && play(game, action);
    if (!next) throw new Error('The game got stuck');
    game = next;
  }
  return game;
}

it.each([1, 2, 3, 4])('leads out to sea at one end and in at the opposite one (%i)', (seed) => {
  const { tiles } = allLaid(seed);
  const board = boardOf(tiles);
  const routes = routesOf(tiles);
  expect(routes.map(({ zones }) => zones)).toEqual(
    channelsOf(tiles).map((ends) => ends.map((area) => board.province(area).id)),
  );
  routes.forEach(({ ways }, index) => {
    const [one, other] = ways;
    // Straight away from each other, and on one line.
    expect(Math.cos(one.angle - other.angle)).toBeCloseTo(-1);
    const across = Math.atan2(one.z - other.z, one.x - other.x);
    expect(Math.cos(one.angle - across)).toBeCloseTo(1);
    ways.forEach((way, end) => {
      const { x, y } = centreOf(
        tiles[tileOf(channelsOf(tiles)[index]?.[end] ?? 0)] ?? { q: 0, r: 0 },
      );
      expect(Math.hypot(way.x - x, way.z - y)).toBeCloseTo(Math.sqrt(3) / 2);
      for (let far = 0.05; far <= way.reach; far += 0.05) {
        const at = alongWay(way, far);
        expect(board.at.has(hexKey(hexAt({ x: at.x, y: at.z }).hex))).toBe(false);
      }
    });
  });
});

it.each([1, 2, 3, 4])(
  'ends every channel away from the letters and lanes of the others (%i)',
  (seed) => {
    const ways = routesOf(allLaid(seed).tiles).flatMap((route) => route.ways);
    for (const way of ways) {
      for (const other of ways) if (other !== way) expect(offLane(way, other)).toBeGreaterThan(0.3);
    }
  },
);
