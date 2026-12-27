import { Euler, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Player } from '@/erebus/game/player';

const STEP = 1 / 60;
const STILL = { right: 0, forward: 0 };
const flat = {
  spawn: new Vector3(0, 0.9, 0),
  resolve(position: Vector3) {
    position.y = 0.9;
    return true;
  },
};

function shoved(isCalm: boolean, strength = 1) {
  const player = new Player(
    flat,
    () => undefined,
    () => isCalm,
  );
  player.shove(new Vector3(1, 0.9, 0), strength);
  let roll = 0;
  for (let t = 0; t < 2; t += STEP) {
    player.update(STEP, STILL, []);
    roll = Math.max(roll, Math.abs(new Euler().setFromQuaternion(player.view, 'YXZ').z));
  }
  return { player, roll };
}

it('is thrown away from whatever shoved them, and comes to rest looking level again', () => {
  const { player, roll } = shoved(false);
  expect(player.body.position.x).toBeLessThan(-0.8);
  expect(roll).toBeGreaterThan(0.1);
  expect(new Euler().setFromQuaternion(player.view, 'YXZ').z).toBeCloseTo(0);
  const at = player.body.position.x;
  player.update(STEP, STILL, []);
  expect(player.body.position.x).toBeCloseTo(at, 2);
});

it('is moved less by a nudge', () => {
  expect(shoved(false, 0.4).player.body.position.x).toBeGreaterThan(
    shoved(false).player.body.position.x,
  );
});

it('keeps the view steady with reduced motion', () => {
  const { player, roll } = shoved(true);
  expect(player.body.position.x).toBeLessThan(-0.8);
  expect(roll).toBeCloseTo(0);
});
