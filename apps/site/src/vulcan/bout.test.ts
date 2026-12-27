// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { Bout } from '@/vulcan/bout';
import { setUp, type Challenge } from '@/vulcan/challenge';
import { loadPhysics } from '@/vulcan/engine/arena';
import { HEIGHTS } from '@/vulcan/engine/view';

const FRAME = 1 / 60;

function until(bout: Bout, isThere: () => boolean, seconds = 60) {
  for (let i = 0; i < seconds * 60 && !isThere(); i++) bout.advance(FRAME);
  expect(isThere(), `stuck while ${bout.snapshot().phase}`).toBe(true);
}
const phaseOf = (bout: Bout) => bout.snapshot().phase;

function start(challenge: Challenge, phase = 'aiming') {
  const bout = new Bout(setUp(challenge, 4));
  until(bout, () => phaseOf(bout) === phase);
  return bout;
}

beforeAll(loadPhysics);

describe('a throw', () => {
  it('heats up, cools down again and leaves with the heat it has', () => {
    const bout = start({ mode: 'campaign', level: 0 });
    bout.begin();
    until(bout, () => bout.heat > 0.95);
    until(bout, () => bout.heat < 0.5);
    const { heat } = bout;
    bout.release();
    expect(phaseOf(bout)).toBe('flying');
    expect(bout.lastHeat[0]).toBe(heat);
  });

  it('is counted once everything lies still, and then it is time to aim again', () => {
    const bout = start({ mode: 'campaign', level: 0 });
    bout.begin();
    until(bout, () => bout.heat > 0.1);
    bout.release();
    expect(bout.snapshot().match.taken).toEqual([0]);
    until(bout, () => phaseOf(bout) === 'aiming');
    expect(bout.snapshot().match.taken).toEqual([1]);
  });

  it('cannot be aimed or changed while it is in the air', () => {
    const bout = start({ mode: 'campaign', level: 9 });
    bout.begin();
    bout.release();
    const { aim } = bout;
    bout.aimAt([0, 3, 0]);
    bout.choose('quake');
    bout.begin();
    expect(bout.aim).toBe(aim);
    expect(bout.snapshot()).toMatchObject({ phase: 'flying', weapon: 'hammer' });
  });

  it('uses a power up', () => {
    const bout = start({ mode: 'campaign', level: 9 });
    bout.choose('quake');
    bout.begin();
    until(bout, () => bout.heat > 0.2);
    bout.release();
    until(bout, () => ['aiming', 'over'].includes(phaseOf(bout)));
    expect(bout.snapshot().match.left).toEqual([[]]);
  });
});

it('keeps the view and the mark within the arena', () => {
  const bout = start({ mode: 'campaign', level: 0 });
  bout.turnView(400, 100);
  expect(bout.view.height).toBe(HEIGHTS.max);
  bout.aimAt([500, 500, 0]);
  expect(Math.hypot(bout.aim[0], bout.aim[2])).toBeLessThanOrEqual(9.001);
  expect(bout.aim[1]).toBeLessThan(30);
});

it('looks at the other castle from either side of a duel', () => {
  const person = { bot: false, powers: [] };
  const bout = start({ mode: 'duel', plan: 0, stuff: 'timber', players: [person, person] });
  expect(bout.center[2]).toBeGreaterThan(0);
  bout.begin();
  bout.release();
  until(bout, () => phaseOf(bout) === 'aiming');
  expect(bout.snapshot().match.turn).toBe(1);
  expect(bout.center[2]).toBeLessThan(0);
});

it('lets a computer think and throw by itself, and nobody throw for it', () => {
  const bot = { bot: true, powers: [] };
  const bout = start({ mode: 'duel', plan: 0, stuff: 'timber', players: [bot, bot] }, 'thinking');
  const { aim } = bout;
  bout.aimAt([0, 0, 0]);
  expect(bout.aim).toBe(aim);
  until(bout, () => phaseOf(bout) === 'heating', 600);
  bout.release();
  expect(phaseOf(bout)).toBe('heating');
  until(bout, () => phaseOf(bout) === 'flying');
  until(bout, () => bout.snapshot().match.taken[0] === 1);
});

it('gives the turn back when the tongs are opened too soon', () => {
  const bout = start({ mode: 'games', contest: 'tongs', people: 1, computers: 0 });
  const block = bout.arena.pieces.find(
    ({ id, block: { at, size } }) =>
      bout.arena.isPullable(id) && size[2] > size[0] && Math.abs(at[0]) < 0.1,
  );
  if (!block) throw new Error('Nothing to pull');
  bout.turnView(-bout.view.yaw, block.at[1] - bout.view.height);
  bout.aimAt(block.at);
  expect(bout.snapshot().held).toBe(block.id);
  bout.begin();
  expect(phaseOf(bout)).toBe('pulling');
  bout.release();
  until(bout, () => phaseOf(bout) === 'aiming');
  expect(bout.snapshot().match.taken).toEqual([0]);
});
