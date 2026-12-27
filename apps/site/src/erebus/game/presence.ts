import { Ray, Vector3 } from 'three';
import { castAtFigure, mayReachFigure, posePresence } from '@/erebus/game/presenceBody';
import { between, type Random } from '@colosseum/core/random';
import { PRESENCE_SURFACE, type Hit, type Sound } from '@/erebus/game/sensing';
import { separate, Walker } from '@/erebus/game/walker';
import type { Territory } from '@/erebus/game/world';

const SPEED = 1.25;
const TURN_SPEED = 4;
const ARRIVE_DISTANCE = 0.6;
const PAUSE = [0.8, 3.5] as const;
const STUCK_TIMEOUT = 0.6;
const STRIDE = 1.35;
const GAIT_BLEND = 5;
const BUMP_COOLDOWN = 1.2;
const TRAP_CHECK_INTERVAL = 0.75;
const TRAP_MIN_PROGRESS = 0.5;
const TRAP_TIMEOUT = 3;
const ESCAPE_MIN_DISTANCE = 5;
/** Close enough that its first step from there can still be heard. */
const ESCAPE_IDEAL_DISTANCE = 13;
const LURE_CHANCE = 0.7;
/** Near enough to a sound to stand and listen to it, for as long as it lasts. */
const LISTENING_DISTANCE = 1.5;

/** Wounds after which it is only wary, hunts, and is gone. */
const HUNTS = 2;
export const FATAL = 3;
const FLEE = { time: 4, speed: 3.3 } as const;
/** Slower than the player walks, so that it can always be left behind. */
const HUNT_SPEED = 2.3;
const HUNT_REST = [6, 12] as const;
const HUNT_STEP = { loudness: 0.3, radius: 6 } as const;
const HUNT_STEP_INTERVAL = [1.8, 3.2] as const;
/** It thinks again about how to get there once its prey has moved this far, or this often. */
const SCENT_DRIFT = 1.5;
const SCENT_TIME = 1.5;
/** How often, once wary, it comes to look at who hurt it. */
const STALK_CHANCE = 0.35;
/** How hard it pushes when wary, and when hunting. */
const SHOVE = { wary: 0.4, hunting: 1 } as const;
const UP = new Vector3(0, 1, 0);

/** Rare and faint: something always audible could always be tracked, and would stop being feared. */
const STEP_INTERVAL = [15, 30] as const;
const STEP = { loudness: 0.1, radius: 4.5 } as const;
const ARRIVAL_STEP = { loudness: 0.18, radius: 6.5 } as const;

/** Once cut, it can be followed for a while. Nothing else ever makes it trackable. */
const BLEED_TIME = 120;
const DRIP_INTERVAL = 5;
const DRIP = { loudness: 0.2, radius: 3 } as const;

/** The route whose end scores highest. */
function furthest(routes: readonly Vector3[][], score: (end: Vector3) => number): Vector3[] {
  let best: Vector3[] = [];
  let highest = -Infinity;
  for (const route of routes) {
    const end = route.at(-1);
    const value = end ? score(end) : -Infinity;
    if (value <= highest) continue;
    highest = value;
    best = route;
  }
  return best;
}

export type Shove = (from: Vector3, strength: number) => void;

/** Something person-shaped that wanders the caves. It means no harm until it is harmed. */
export class Presence {
  readonly body: Walker;
  private path: Vector3[] = [];
  private readonly trapAnchor: Vector3;
  private yaw = 0;
  private pause = 0;
  private stuck = 0;
  private bumpCooldown = 0;
  private trapTimer = 0;
  private confined = 0;
  private walkPhase = 0;
  private gait = 0;
  private stepTimer: number;
  private bleeding = 0;
  private wounds = 0;
  private fleeing = 0;
  private resting = 0;
  private scent: Vector3 | null = null;
  private scentAge = 0;
  private pose: ReturnType<typeof posePresence> | null = null;

  constructor(
    private readonly world: Territory,
    private readonly random: Random,
    private readonly emit: (sound: Sound) => void,
    start: Vector3,
    /** Sets the shade of red its sounds are seen in. */
    readonly voice = 0,
    private readonly shove: Shove = () => undefined,
  ) {
    this.body = new Walker(start.clone(), { radius: 0.32, height: 1.8 }, world);
    this.trapAnchor = this.body.position.clone();
    this.stepTimer = between(random, ...STEP_INTERVAL);
    this.wander();
  }

  /** `lure` is a sound worth going to look at. */
  update(delta: number, player: Walker, lure: Vector3 | null = null): void {
    const { position } = this.body;
    const before = position.clone();
    this.fleeing = Math.max(0, this.fleeing - delta);
    this.resting = Math.max(0, this.resting - delta);
    const hunting = this.wounds >= HUNTS && this.fleeing === 0 && this.resting === 0;
    if (hunting && lure && position.distanceTo(lure) < LISTENING_DISTANCE) this.listen();
    else if (hunting) this.hunt(delta, lure ?? player.position);
    const speed = this.fleeing > 0 ? FLEE.speed : hunting ? HUNT_SPEED : SPEED;
    const heading = this.heading(delta, lure, player.position);
    this.body.move(heading.x * speed, heading.z * speed, delta);
    const touching = separate(this.body, player);
    const travelled = position.distanceTo(before);

    this.bumpCooldown = Math.max(0, this.bumpCooldown - delta);
    if (touching && this.bumpCooldown === 0) {
      if (this.wounds > 0 && this.fleeing === 0) {
        this.shove(position, hunting ? SHOVE.hunting : SHOVE.wary);
        this.resting = between(this.random, ...HUNT_REST);
      }
      this.retreatFrom(player.position);
    } else if (this.pause <= 0 && travelled < speed * delta * 0.3) {
      this.stuck += delta;
      if (this.stuck > STUCK_TIMEOUT) this.wander(lure, player.position);
    } else {
      this.stuck = 0;
    }

    this.checkTrapped(delta, player.position);
    this.animate(delta, travelled, speed);

    this.stepTimer -= delta;
    if (hunting) this.stepTimer = Math.min(this.stepTimer, HUNT_STEP_INTERVAL[1]);
    if (this.stepTimer <= 0) {
      if (hunting) this.step(HUNT_STEP, HUNT_STEP_INTERVAL);
      else this.step(STEP);
    }
    if (this.bleeding > 0) {
      const drips = Math.floor(this.bleeding / DRIP_INTERVAL);
      this.bleeding -= delta;
      if (Math.floor(this.bleeding / DRIP_INTERVAL) < drips) this.sound(DRIP);
    }
  }

  /**
   * Cut with the knife. It runs, but its blood can be heard to fall. Returns how often it has been
   * cut: from the second time it comes back for whoever did it.
   */
  wound(player: Vector3): number {
    this.wounds++;
    this.bleeding = BLEED_TIME;
    this.fleeing = FLEE.time;
    this.sound(this.wounds < FATAL ? DRIP : { loudness: 0.9, radius: 10 });
    this.retreatFrom(player);
    return this.wounds;
  }

  /** Simply elsewhere, with one step from the new spot: silence would look like a fault. */
  escape(player: Vector3): void {
    this.confined = 0;
    const { radius, height } = this.body.capsule;
    // Slimmer than the real body, so the uneven floor does not rule out good spots.
    const slim = { radius: radius - 0.04, height: height - 0.12 };
    const unease = (spot: Vector3) => Math.abs(spot.distanceTo(player) - ESCAPE_IDEAL_DISTANCE);
    const destination = this.world
      .havens()
      .filter((spot) => spot.distanceTo(player) >= ESCAPE_MIN_DISTANCE)
      .sort((a, b) => unease(a) - unease(b))
      .find((spot) => !this.world.overlaps(spot, slim));
    if (!destination) return;

    this.body.place(destination);
    this.trapAnchor.copy(destination);
    this.bumpCooldown = BUMP_COOLDOWN;
    this.wander();
    this.pause = 0;
    this.step(ARRIVAL_STEP);
  }

  cast(origin: Vector3, direction: Vector3, range: number): Hit | null {
    const ray = new Ray(
      origin.clone().sub(this.body.position).applyAxisAngle(UP, -this.yaw),
      direction.clone().applyAxisAngle(UP, -this.yaw),
    );
    if (!mayReachFigure(ray)) return null;
    this.pose ??= posePresence(this.walkPhase, this.gait);
    const hit = castAtFigure(this.pose, ray, range);
    return (
      hit && {
        point: origin.clone().addScaledVector(direction, hit.distance),
        normal: hit.normal.applyAxisAngle(UP, this.yaw),
        distance: hit.distance,
        surface: PRESENCE_SURFACE,
      }
    );
  }

  /** Unit direction to walk in, or zero while pausing. Also turns to face it. */
  private heading(delta: number, lure: Vector3 | null, player: Vector3): Vector3 {
    if (this.pause > 0) {
      this.pause -= delta;
      return new Vector3();
    }
    const target = this.path[0];
    if (!target) {
      this.wander(lure, player);
      return new Vector3();
    }
    const heading = target.clone().sub(this.body.position).setY(0);
    if (heading.length() <= ARRIVE_DISTANCE) {
      this.path.shift();
      return new Vector3();
    }
    heading.normalize();
    const turn = Math.atan2(-heading.x, -heading.z) - this.yaw;
    this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(delta * TURN_SPEED, 1);
    return heading;
  }

  /** Stands still by choice, so it is not taken for being trapped. */
  private listen(): void {
    this.path = [];
    this.pause = PAUSE[0];
  }

  /** Follows whatever it is after. */
  private hunt(delta: number, prey: Vector3): void {
    this.pause = 0;
    this.scentAge += delta;
    const isFresh = this.scent && this.scent.distanceTo(prey) < SCENT_DRIFT;
    if (this.path.length > 0 && isFresh && this.scentAge < SCENT_TIME) return;
    this.scent = prey.clone();
    this.scentAge = 0;
    this.path = this.world.way(this.body.position, prey);
  }

  private wander(lure: Vector3 | null = null, player: Vector3 | null = null): void {
    const { position } = this.body;
    this.pause = between(this.random, ...PAUSE);
    this.stuck = 0;
    this.path = [];
    this.scent = null;
    if (lure && position.distanceTo(lure) < LISTENING_DISTANCE) return;
    if (lure && this.random() < LURE_CHANCE) this.path = this.world.way(position, lure);
    else if (player && this.wounds > 0 && this.random() < STALK_CHANCE) {
      this.path = this.world.way(position, player);
    }
    if (this.path.length > 0) return;
    const routes = this.world.routes(position);
    this.path = routes[Math.floor(this.random() * routes.length)] ?? [];
  }

  /** Having walked into someone, it leaves at once, by a way that cannot be predicted. */
  private retreatFrom(from: Vector3): void {
    this.scent = null;
    this.bumpCooldown = BUMP_COOLDOWN;
    const routes = this.world.routes(this.body.position);
    this.path = furthest(routes, (end) => end.distanceTo(from) * between(this.random, 0.7, 1.3));
    this.pause = 0;
    this.stuck = 0;
  }

  /**
   * It must never be cornered. This measures progress over time, because "blocked right now" is
   * reset by every bump, so a player who kept pushing could hold it in place for good.
   */
  private checkTrapped(delta: number, player: Vector3): void {
    if (this.pause > 0) return;
    this.trapTimer += delta;
    if (this.trapTimer < TRAP_CHECK_INTERVAL) return;
    this.trapTimer = 0;

    const moved = this.body.position.distanceTo(this.trapAnchor) >= TRAP_MIN_PROGRESS;
    this.confined = moved ? 0 : this.confined + TRAP_CHECK_INTERVAL;
    this.trapAnchor.copy(this.body.position);
    if (this.confined >= TRAP_TIMEOUT) this.escape(player);
  }

  /** The stride follows distance covered, so the feet never skate. */
  private animate(delta: number, travelled: number, speed: number): void {
    this.walkPhase = (this.walkPhase + (travelled / STRIDE) * Math.PI * 2) % (Math.PI * 2);
    const walking = travelled > speed * delta * 0.25 ? 1 : 0;
    this.gait += (walking - this.gait) * Math.min(delta * GAIT_BLEND, 1);
    this.pose = null;
  }

  private step(
    step: Pick<Sound, 'loudness' | 'radius'>,
    interval: readonly [number, number] = STEP_INTERVAL,
  ): void {
    this.stepTimer = between(this.random, ...interval);
    this.sound(step);
  }

  private sound(sound: Pick<Sound, 'loudness' | 'radius'>): void {
    const { position } = this.body;
    const origin = position.clone().setY(position.y - 0.85);
    this.emit({ origin, ...sound, byPlayer: false, voice: this.voice });
  }
}
