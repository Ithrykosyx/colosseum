import { Vector3 } from 'three';
import { between, type Random } from '@colosseum/core/random';
import { VOICES } from '@/erebus/game/palette';
import type { Sound } from '@/erebus/game/sensing';
import type { World } from '@/erebus/game/world';

/*
 * What the underworld does of its own accord. Two of these tell the way, two take something, and
 * the rest are only felt.
 */
export const OMENS = ['tremor', 'water', 'draft', 'hush', 'passing', 'called', 'wail'] as const;
export type Omen = (typeof OMENS)[number];

/** How likely each is near the top, and near the bottom. */
const ODDS: Record<Omen, readonly [number, number]> = {
  tremor: [2, 3],
  water: [2, 2],
  draft: [3, 1.5],
  hush: [1, 2.5],
  passing: [1.5, 2],
  called: [0.5, 2],
  wail: [1, 2.5],
};
const INTERVAL = [28, 75] as const;
/** How long a name that was called draws whatever heard it. */
const CALL_TIME = 12;

const TRICKLE = { loudness: 0.4, radius: 3.5, every: 0.3 } as const;
const GUST = { loudness: 0.22, radius: 6, every: 0.22 } as const;
const RUBBLE = { loudness: 0.6, radius: 6 } as const;
const SHADE = { loudness: 0.35, radius: 4, every: 0.16 } as const;
/** Heard from the middle of the tunnel rather than its floor, so that it runs up the walls. */
const WAIL = { loudness: 0.6, radius: 5, every: 0.13, height: 0.4 } as const;
const HALF_BODY = 0.85;

/** `height` is measured from the middle of a body, and is at its feet unless given. */
type Heard = Pick<Sound, 'loudness' | 'radius'> & { height?: number };

/** Points along a way, evenly spaced. */
function spaced(way: readonly Vector3[], from: Vector3, spacing: number, most: number): Vector3[] {
  const points: Vector3[] = [];
  let last = from.clone();
  for (const target of way) {
    const steps = Math.floor(last.distanceTo(target) / spacing);
    for (let step = 1; step <= steps && points.length < most; step++) {
      points.push(last.clone().lerp(target, step / steps));
    }
    last = target;
  }
  return points;
}

export class Omens {
  /** Where a name was called, while anything still listens. */
  lure: Vector3 | null = null;
  /** How many times faster than usual they come. */
  rate = 1;
  private next: number;
  private calling = 0;
  private last: Omen | null = null;
  private clock = 0;
  private sounds: { at: number; sound: Sound }[] = [];
  private summoned: { at: number; omen: Omen | null }[] = [];

  constructor(
    private readonly world: Pick<World, 'wayToward' | 'routes' | 'stir'>,
    private readonly random: Random,
    private readonly emit: (sound: Sound) => void,
  ) {
    this.next = between(random, ...INTERVAL);
  }

  /** `sunk` runs from 0 at the top to 1 at the bottom. Returns what happened, and which way. */
  update(
    delta: number,
    player: Vector3,
    sunk: number,
    heading: Vector3,
  ): { omen: Omen; toward: Vector3 | null } | null {
    this.clock += delta;
    this.calling -= delta;
    if (this.calling <= 0) this.lure = null;
    for (const { sound } of this.sounds.filter(({ at }) => at <= this.clock)) this.emit(sound);
    this.sounds = this.sounds.filter(({ at }) => at > this.clock);

    this.next -= delta * this.rate;
    const summons = this.summoned.find(({ at }) => at <= this.clock);
    if (this.next > 0 && !summons) return null;
    if (summons) this.summoned = this.summoned.filter((each) => each !== summons);
    else this.next = between(this.random, ...INTERVAL);
    const omen = summons?.omen ?? this.draw(sunk);
    this.last = omen;
    return { omen, toward: this.happen(omen, player, heading) };
  }

  /** Brings one after so many seconds, whatever else happens. Null leaves which one to chance. */
  summon(delay: number, omen: Omen | null): void {
    this.summoned.push({ at: this.clock + delay, omen });
  }

  /** Never the same twice in a row. */
  private draw(sunk: number): Omen {
    const choices = OMENS.filter((omen) => omen !== this.last).map((omen) => {
      const [top, bottom] = ODDS[omen];
      return { omen, odds: top + (bottom - top) * sunk };
    });
    let left = this.random() * choices.reduce((sum, { odds }) => sum + odds, 0);
    return choices.find(({ odds }) => (left -= odds) < 0)?.omen ?? 'tremor';
  }

  private happen(omen: Omen, player: Vector3, heading: Vector3): Vector3 | null {
    if (omen === 'tremor') {
      this.world.stir();
      for (let i = 0; i < 7; i++) {
        const spot = new Vector3(between(this.random, -5, 5), 0, between(this.random, -5, 5));
        this.later(between(this.random, 0, 1.6), spot.add(player), RUBBLE);
      }
    }
    if (omen === 'water') return this.run(this.world.wayToward(player, true), player, TRICKLE);
    if (omen === 'draft') return this.run(this.world.wayToward(player, false), player, GUST);
    if (omen === 'passing') {
      const routes = this.world.routes(player).sort((a, b) => b.length - a.length);
      const way = routes[Math.floor((this.random() * routes.length) / 2)] ?? [];
      const voice = Math.floor(this.random() * VOICES);
      return this.run(way, player, SHADE, { byPlayer: false, voice });
    }
    if (omen === 'wail') this.sweep(player, heading);
    if (omen === 'called') {
      this.lure = player.clone();
      this.calling = CALL_TIME;
    }
    return null;
  }

  /** A cry that comes down the way ahead, washes over the player and goes on behind them. */
  private sweep(player: Vector3, heading: Vector3): void {
    const routes = this.world.routes(player);
    /** How far the end of a way lies in front of the player. */
    const lead = (way: readonly Vector3[]) => way.at(-1)?.clone().sub(player).dot(heading) ?? 0;
    const ways = routes.sort((a, b) => lead(b) - lead(a));
    const [ahead, behind] = [ways[0] ?? [], ways.at(-1) ?? []];
    [
      ...spaced(ahead, player, 1.3, 14).reverse(),
      player.clone(),
      ...(behind === ahead ? [] : spaced(behind, player, 1.3, 12)),
    ].forEach((point, index) => this.later(index * WAIL.every, point, WAIL));
  }

  /** Sounds that run ahead along a way. Returns where they are first heard. */
  private run(
    way: readonly Vector3[],
    player: Vector3,
    { every, ...sound }: { loudness: number; radius: number; every: number },
    maker?: Pick<Sound, 'byPlayer' | 'voice'>,
  ): Vector3 | null {
    const points = spaced(way, player, 1.3, 16);
    points.forEach((point, index) => this.later(index * every, point, sound, maker));
    return points[1] ?? points[0] ?? null;
  }

  private later(
    delay: number,
    at: Vector3,
    { loudness, radius, height = -HALF_BODY }: Heard,
    // Not alien: only a presence may be seen in its colors.
    maker: Pick<Sound, 'byPlayer' | 'voice'> = { byPlayer: true },
  ): void {
    const origin = at.clone().setY(at.y + height);
    this.sounds.push({ at: this.clock + delay, sound: { origin, loudness, radius, ...maker } });
  }
}
