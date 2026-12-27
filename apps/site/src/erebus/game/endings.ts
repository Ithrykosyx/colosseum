import { Vector3 } from 'three';
import { between, type Random } from '@colosseum/core/random';
import type { PointBatch } from '@/erebus/game/sensing';

export const ENDINGS = ['asphodel', 'tartarus'] as const;
export type Ending = (typeof ENDINGS)[number];

/** How far one can fall before the shaft repeats, unnoticed. */
export const SHAFT_PERIOD = 24;
const SHAFT_RADIUS = 3.4;

type Dot = readonly [at: Vector3, intensity: number, tint: number];

function toBatch(dots: readonly Dot[]): PointBatch {
  return {
    positions: dots.map(([at]) => at),
    intensities: dots.map(([, intensity]) => intensity),
    waveDistances: dots.map(([, , tint]) => tint),
  };
}

/** A field of asphodel under stars, seen from where the origin is: pale flowers, as far as it goes. */
export function meadow(random: Random): PointBatch {
  const dots: Dot[] = [];
  const ground = (x: number, z: number) =>
    -1.6 + Math.sin(x * 0.21) * 0.25 + Math.cos(z * 0.16 + x * 0.05) * 0.35;
  for (let flower = 0; flower < 2600; flower++) {
    const distance = 1.6 + 46 * random() ** 1.5;
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const y = ground(x, z);
    const tall = between(random, 0.5, 1.05);
    const lean = between(random, -0.12, 0.12);
    const dim = 1 / (1 + distance * 0.05);
    const stalk = Math.max(3, Math.round(16 * dim));
    for (let k = 0; k < stalk; k++) {
      const up = k / stalk;
      dots.push([new Vector3(x + lean * up * up, y + tall * up, z), 0.3 * dim, 1]);
    }
    const tint = random() < 0.25 ? 3 : 0;
    const blossoms = Math.max(2, Math.round(7 * dim));
    for (let b = 0; b < blossoms; b++) {
      const up = 0.62 + (0.42 * b) / blossoms;
      const heart = new Vector3(x + lean * up * up, y + tall * up, z);
      const turn = random() * Math.PI;
      for (let petal = 0; petal < 6; petal++) {
        const around = turn + (petal / 6) * Math.PI * 2;
        const reach = new Vector3(Math.cos(around), 0.25, Math.sin(around)).multiplyScalar(0.055);
        dots.push([heart.clone().add(reach), 0.95 * dim, tint]);
      }
    }
  }
  for (let star = 0; star < 1400; star++) {
    const angle = random() * Math.PI * 2;
    const height = between(random, 0.05, 1);
    const across = Math.sqrt(1 - height * height);
    const at = new Vector3(Math.cos(angle) * across, height, Math.sin(angle) * across);
    dots.push([at.multiplyScalar(90), between(random, 0.15, 0.8), random() < 0.2 ? 2 : 0]);
  }
  return toBatch(dots);
}

/** A shaft with no floor, brighter the further down it goes. It repeats, so a fall never ends. */
export function shaft(random: Random): PointBatch {
  const dots: Dot[] = [];
  for (let i = 0; i < 26_000; i++) {
    const angle = random() * Math.PI * 2;
    const down = random() * SHAFT_PERIOD;
    const wave = (down / SHAFT_PERIOD) * Math.PI * 2;
    const ledge = Math.sin(wave * 6 + Math.sin(angle * 3) * 1.2) * 0.35;
    const radius = SHAFT_RADIUS + Math.sin(angle * 5 + wave) * 0.35 + ledge;
    for (const turn of [0, 1, 2]) {
      const at = new Vector3(
        Math.cos(angle) * radius,
        -(down + turn * SHAFT_PERIOD),
        Math.sin(angle) * radius,
      );
      dots.push([at, 0.25 + turn * 0.3, turn === 0 ? 0 : 2]);
    }
  }
  return toBatch(dots);
}
