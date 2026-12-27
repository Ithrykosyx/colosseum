import { between } from '@colosseum/core/random';
import { boardOf, type Board } from '@/pallas/engine/board';
import { centreOf, hexKey, neighbour, SIDES, type Hex } from '@/pallas/engine/hex';
import type { Tile } from '@/pallas/engine/tiles';
import type { Crowd } from '@/pallas/scene/crowd';

/*
 * What goes on by itself on the water around a war: now and then a wave rolls in, and very rarely
 * a shark passes. None of it means anything to the game.
 */

/** Seconds. */
const WAVE = { time: 4.5, from: 1.5, to: 4 };
const SHARK = { time: 9, from: 60, to: 180 };
/** Where a wave rises and where it is gone, measured from the middle of its place to the coast. */
const ROLL = { from: -0.5, to: 0.45 };
const CIRCLE = 0.42;
/** With land on more sides than this, a place is too narrow for a shark. */
const NARROW = 3;

interface Spot {
  x: number;
  z: number;
  /** Where a wave is going, or where a shark begins its circle. */
  angle: number;
  age: number;
}

const pick = <T>(all: readonly T[]) => all[Math.floor(Math.random() * all.length)];

export class Sea {
  private waves: Spot[] = [];
  private shark: Spot | null = null;
  private nextWave = 0;
  private nextShark = between(Math.random, SHARK.from, SHARK.to);

  constructor(
    private readonly crowd: Crowd,
    private readonly seaLevel: () => number,
  ) {}

  update(delta: number, tiles: readonly Tile[]): void {
    const board = boardOf(tiles);
    this.nextWave -= delta;
    if (this.nextWave <= 0) {
      this.nextWave = between(Math.random, WAVE.from, WAVE.to);
      const place = pick(board.frontier());
      const side = place && pick(coastsOf(board, place));
      if (place && side !== undefined) this.waves.push(spotIn(place, (side * Math.PI) / 3));
    }
    this.nextShark -= delta;
    if (this.nextShark <= 0) {
      this.nextShark = between(Math.random, SHARK.from, SHARK.to);
      const place = pick(board.frontier().filter((each) => board.crowd(each) <= NARROW));
      if (place) this.shark = spotIn(place, Math.random() * Math.PI * 2);
    }

    this.waves = this.waves.filter((wave) => (wave.age += delta) < WAVE.time);
    for (const { x, z, angle, age } of this.waves) {
      const share = age / WAVE.time;
      const far = ROLL.from + (ROLL.to - ROLL.from) * share;
      const height = Math.sin(share * Math.PI);
      this.crowd.draw('wave', {
        x: x + Math.cos(angle) * far,
        y: this.seaLevel() + 0.01 + height * 0.06,
        z: z + Math.sin(angle) * far,
        yaw: Math.PI / 2 - angle,
        size: height * 1.6,
      });
    }
    if (!this.shark) return;
    this.shark.age += delta;
    const share = this.shark.age / SHARK.time;
    if (share >= 1) {
      this.shark = null;
      return;
    }
    const turned = this.shark.angle + share * Math.PI * 1.6;
    // It comes up, and goes down again.
    const depth = 1 - Math.min(1, Math.sin(share * Math.PI) * 2.5);
    this.crowd.draw('fin', {
      x: this.shark.x + Math.cos(turned) * CIRCLE,
      y: this.seaLevel() + 0.03 - depth * 0.24,
      z: this.shark.z + Math.sin(turned) * CIRCLE,
      yaw: -turned,
      size: 1.4,
    });
  }
}

const coastsOf = (board: Board, place: Hex) =>
  SIDES.filter((side) => board.at.has(hexKey(neighbour(place, side))));

function spotIn(place: Hex, angle: number): Spot {
  const { x, y } = centreOf(place);
  return { x, z: y, angle, age: 0 };
}
