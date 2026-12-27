import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FATAL, Presence } from '@/erebus/game/presence';
import { seeded } from '@colosseum/core/random';
import { PRESENCE_SURFACE, type Sound } from '@/erebus/game/sensing';
import { Walker } from '@/erebus/game/walker';
import type { Territory } from '@/erebus/game/world';

const STEP = 1 / 60;
const FAR_AWAY = new Vector3(100, 1, 100);
const BODY = { radius: 0.35, height: 1.8 };

const START = new Vector3(-3.5, 1, -3);
/** An open plain with four places to walk between. */
const havens = [START, new Vector3(6, 0.9, -3), new Vector3(-3, 0.9, 8), new Vector3(5, 0.9, 6)];

const flatFloor: Territory = {
  resolve(position) {
    if (position.y > 0.9) return false;
    position.y = 0.9;
    return true;
  },
  overlaps: () => false,
  routes: () => havens.map((haven) => [haven.clone()]),
  way: (_, to) => [to.clone()],
  havens: () => havens,
};

function setUp(world = flatFloor) {
  const sounds: Sound[] = [];
  const shoves: number[] = [];
  const presence = new Presence(
    world,
    seeded(4),
    (sound) => sounds.push(sound),
    START,
    2,
    (_, strength) => shoves.push(strength),
  );
  return { presence, sounds, shoves };
}

describe('Presence', () => {
  it('is heard rarely, faintly, and never as the player', () => {
    const { presence, sounds } = setUp();
    const player = new Walker(FAR_AWAY.clone(), BODY, flatFloor);
    for (let t = 0; t < 300; t += STEP) presence.update(STEP, player);
    expect(sounds.length).toBeGreaterThanOrEqual(10);
    expect(sounds.length).toBeLessThanOrEqual(20);
    expect(sounds.every((sound) => !sound.byPlayer && sound.loudness <= 0.1)).toBe(true);
  });

  it('cannot be held in place: it escapes, away from the player, with a louder step', () => {
    const { presence, sounds } = setUp({
      ...flatFloor,
      // Walls so close on every side that it can make no progress.
      resolve(position, capsule) {
        if (Math.hypot(position.x + 3.5, position.z + 3) < 1) position.setX(-3.5).setZ(-3);
        return flatFloor.resolve(position, capsule);
      },
    });
    const player = new Walker(new Vector3(-3.5, 0.9, -2), BODY, flatFloor);
    for (let t = 0; t < 30 && !sounds.some((sound) => sound.loudness > 0.1); t += STEP) {
      presence.update(STEP, player);
    }
    expect(sounds.some((sound) => sound.loudness > 0.1)).toBe(true);
    expect(presence.body.position.distanceTo(player.position)).toBeGreaterThan(4.5);
  });

  it('lands on its feet when it escapes from a fall', () => {
    let gone = true;
    const { presence } = setUp({
      ...flatFloor,
      // Thin, like the real floor: anything fast enough passes through it.
      resolve: (position, capsule) =>
        !gone && position.y > 0.4 && flatFloor.resolve(position, capsule),
    });
    const player = new Walker(FAR_AWAY.clone(), BODY, flatFloor);
    for (let t = 0; t < 3; t += STEP) presence.update(STEP, player);
    expect(presence.body.position.y).toBeLessThan(-30);
    gone = false;
    presence.escape(player.position);
    for (let t = 0; t < 1; t += STEP) presence.update(STEP, player);
    expect(presence.body.position.y).toBeCloseTo(0.9);
  });

  it('never overlaps the player it walks into', () => {
    const { presence } = setUp();
    const player = new Walker(new Vector3(-3, 0.9, -2.5), BODY, flatFloor);
    for (let t = 0; t < 60; t += STEP) {
      presence.update(STEP, player);
      const { x, z } = presence.body.position;
      expect(Math.hypot(x - player.position.x, z - player.position.z)).toBeGreaterThan(0.66);
    }
  });

  it('blocks rays with a body, not a box: head and torso solid, clear beside the neck', () => {
    const { presence } = setUp();
    const { x, y, z } = presence.body.position;
    const probe = (dx: number, dy: number) =>
      presence.cast(new Vector3(x + dx, y + dy, z + 3), new Vector3(0, 0, -1), 10)?.surface;
    expect(probe(0, 0.7)).toBe(PRESENCE_SURFACE);
    expect(probe(0, 0.3)).toBe(PRESENCE_SURFACE);
    expect(probe(0.2, 0.7)).toBeUndefined();
    expect(probe(0, -0.7)).toBeUndefined();
  });

  it('is told apart from others by its voice', () => {
    const { presence, sounds } = setUp();
    presence.escape(FAR_AWAY);
    expect(sounds.map(({ voice }) => voice)).toEqual([2]);
  });

  it('goes to look at a sound that draws it, more often than not', () => {
    const { presence } = setUp();
    const player = new Walker(FAR_AWAY.clone(), BODY, flatFloor);
    const lure = new Vector3(6, 0.9, -3);
    let near = 0;
    for (let i = 0; i < 300 / STEP; i++) {
      presence.update(STEP, player, lure);
      if (presence.body.position.distanceTo(lure) < 2) near++;
    }
    expect(near * STEP).toBeGreaterThan(150);
  });

  it('can be followed by its blood for two minutes after it is cut, and no longer', () => {
    const { presence, sounds } = setUp();
    const player = new Walker(FAR_AWAY.clone(), BODY, flatFloor);
    presence.wound(START);
    const drips = () => sounds.filter(({ loudness }) => loudness === 0.2).length;
    for (let t = 0; t < 125; t += STEP) presence.update(STEP, player);
    expect(drips()).toBeGreaterThanOrEqual(24);
    const afterwards = drips();
    for (let t = 0; t < 60; t += STEP) presence.update(STEP, player);
    expect(drips()).toBe(afterwards);
  });

  it('never lays a hand on someone who has not harmed it', () => {
    const { presence, shoves } = setUp();
    const player = new Walker(new Vector3(-3, 0.9, -2.5), BODY, flatFloor);
    for (let t = 0; t < 120; t += STEP) presence.update(STEP, player);
    expect(shoves).toEqual([]);
  });

  it('runs when it is cut, and after the second time comes back to shove, again and again', () => {
    const { presence, shoves } = setUp();
    const player = new Walker(new Vector3(-3.5, 0.9, -4), BODY, flatFloor);
    expect([presence.wound(player.position), presence.wound(player.position)]).toEqual([1, 2]);
    const before = presence.body.position.distanceTo(player.position);
    for (let t = 0; t < 2; t += STEP) presence.update(STEP, player);
    expect(presence.body.position.distanceTo(player.position)).toBeGreaterThan(before);
    expect(shoves).toEqual([]);
    for (let t = 0; t < 90; t += STEP) presence.update(STEP, player);
    expect(shoves.filter((strength) => strength === 1).length).toBeGreaterThanOrEqual(3);
    expect(presence.wound(player.position)).toBe(FATAL);
  });

  it('can be drawn off by a sound while it hunts', () => {
    const { presence, shoves } = setUp();
    const player = new Walker(new Vector3(-3.5, 0.9, -4), BODY, flatFloor);
    presence.wound(player.position);
    presence.wound(player.position);
    const lure = new Vector3(20, 0.9, 20);
    for (let t = 0; t < 30; t += STEP) presence.update(STEP, player, lure);
    expect(presence.body.position.distanceTo(lure)).toBeLessThan(2);
    expect(shoves).toEqual([]);
  });
});
