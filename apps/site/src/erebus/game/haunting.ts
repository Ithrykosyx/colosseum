import type { Vector3 } from 'three';
import { between, type Random } from '@colosseum/core/random';
import { VOICES } from '@/erebus/game/palette';
import { Presence, type Shove } from '@/erebus/game/presence';
import type { CastRay, Hit, Sound } from '@/erebus/game/sensing';
import { TARTARUS } from '@/erebus/game/terrain';
import type { Walker } from '@/erebus/game/walker';
import type { World } from '@/erebus/game/world';

export const MAX_PRESENCES = VOICES;
const ARRIVAL_INTERVAL = [45, 100] as const;
const FIRST_DISTANCE = 10;
/** Beyond this it could not be met again, so it comes back into reach. */
const TOO_FAR = 34;

/** Every presence in the caves. It begins with one, and the deeper the player, the more there are. */
export class Haunting {
  presences: Presence[] = [];
  private arrival: number;

  constructor(
    private readonly world: World,
    private readonly random: Random,
    private readonly emit: (sound: Sound) => void,
    private readonly shove?: Shove,
  ) {
    this.arrival = between(random, ...ARRIVAL_INTERVAL);
    this.arrive(world.spawn);
  }

  get bodies(): Walker[] {
    return this.presences.map(({ body }) => body);
  }

  /** `isLost` tells whether a place is no longer what it was. */
  update(
    delta: number,
    player: Walker,
    isLost: (at: Vector3) => boolean,
    lure: Vector3 | null,
    depth: number,
  ): void {
    this.arrival -= delta;
    if (this.arrival <= 0) {
      this.arrival = between(this.random, ...ARRIVAL_INTERVAL);
      const most = Math.ceil((depth / TARTARUS) * MAX_PRESENCES);
      if (this.presences.length < Math.min(Math.max(most, 1), MAX_PRESENCES))
        this.arrive(player.position);
    }
    for (const presence of this.presences) {
      const { position } = presence.body;
      const adrift =
        !this.world.holds(position) ||
        isLost(position) ||
        position.distanceTo(player.position) > TOO_FAR;
      if (adrift) presence.escape(player.position);
      // With nowhere to go yet it waits, rather than falling out of the world.
      if (this.world.holds(position)) presence.update(delta, player, lure);
    }
  }

  /** Gone for good, though something else may come in its place. */
  remove(presence: Presence): void {
    this.presences = this.presences.filter((each) => each !== presence);
  }

  cast(...[origin, direction, range]: Parameters<CastRay>): (Hit & { presence: Presence }) | null {
    let nearest: (Hit & { presence: Presence }) | null = null;
    for (const presence of this.presences) {
      const hit = presence.cast(origin, direction, nearest?.distance ?? range);
      if (hit) nearest = { ...hit, presence };
    }
    return nearest;
  }

  private arrive(player: Vector3): void {
    const spots = this.world.havens().filter((spot) => spot.distanceTo(player) >= FIRST_DISTANCE);
    const start = spots[Math.floor(this.random() * spots.length)];
    if (!start) return;
    const taken = this.presences.map(({ voice }) => voice);
    const voice = Array.from({ length: MAX_PRESENCES }, (_, each) => each).find(
      (each) => !taken.includes(each),
    );
    this.presences.push(new Presence(this.world, this.random, this.emit, start, voice, this.shove));
  }
}
