import type * as Rapier from '@dimforge/rapier3d-compat';
import {
  deckOf,
  densityOf,
  heartOf,
  MATTER,
  toughnessOf,
  volumeOf,
  type Block,
  type Kind,
  type Shape,
  type Vec,
} from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import {
  cornersOf,
  lengthOf,
  meeting,
  minus,
  plus,
  reachOf,
  rotate,
  scaled,
  turnedParts,
  turnOf,
  type Turn,
} from '@/vulcan/engine/shapes';
import {
  abyssHunger,
  abyssRadius,
  boltDepth,
  featherCount,
  frostRadius,
  GRAVITY,
  isMissile,
  MISSILES,
  QUAKE_RADIUS,
  spearDepth,
  thunderRadius,
  velocitiesOf,
  type Shot,
  type Weapon,
} from '@/vulcan/engine/weapons';

export const TICK = 1 / 60;

/**
 * How neighbors cling below the heart and above it, as a share of the lighter one's weight. They
 * let go for good once they are too far apart, or lean too many degrees away from each other.
 */
const HOLD = {
  below: { share: 5, reach: 0.22, lean: 26, stiffness: 260, fades: false },
  above: { share: 0.9, reach: 0.1, lean: 8, stiffness: 120, fades: true },
};
/** What is only set down on top, and rolls off as soon as it tips. */
const LOOSE: ReadonlySet<Kind> = new Set(['gold', 'laurel']);
/** How much of the swing between two neighbors is lost, or they would tremble for ever. */
const GIVE = 4;
/** How far a drum's rim is rounded off. What stands on a sharp one falls into it before it holds. */
const RIM = 0.02;
/** How many times as heavy as what they are made of blocks are at the foot, the heart and the top. */
const BALLAST = { low: 5, heart: 1.8, high: 0.8 };
/** How much harder the lowest blocks are to break. It fades to nothing at the heart. */
const FOOTING = 2;

/** Greek fire goes off when it and another block meet at this speed, in meters a second. */
const CRASH = 5;

const MISSILE_LIFE = 260;
/** Arrows are gone sooner, because the next ones are waiting. */
const ARROW_LIFE = 110;
/** A quake sways the top more than the foot. */
const QUAKE = { ticks: 110, pace: 0.22, foot: 0.3, top: 2.2 };
/**
 * Everything has come to rest once nothing got further than this in so many ticks. Speed would not
 * do, because what is held by its neighbors can tremble in place for ages.
 */
const STILL = { stray: 0.06, ticks: 24, longest: 900 };
const DRAG = { speed: 0.05, spin: 0.35 };
/**
 * What trembles is on average where it was from one spell of ticks to the next. What creeps goes
 * no faster than before, and would lie still in reality. What gives way does neither.
 */
const TREMBLE = { spell: 60, stray: 0.004, creep: 0.02, faster: 1.1 };
/**
 * What has rocked on one spot for so many ticks loses its swing, as anything real does. It is far
 * too little to hold up what is falling, and is over once a piece gets this far from the spot.
 */
const ROCKING = { after: 120, spot: 0.5, drag: { speed: 0.3, spin: 3 } };
/** What lies on the ground stays there instead of rolling about. */
const LYING = { speed: 1.6, spin: 3 };
/** What a drum on its side loses to the floor each second, in meters a second. */
const ROLLING = 0.5;
const TUG_SPEED = 1.5;
/** What has fallen lies there for so many ticks, and then crumbles away. */
const LYING_FOR = 34;
/**
 * What a thrown thing cracks concrete with, as a share of what breaks it, however low it stands.
 * A crack only counts as the first blow once it is over.
 */
const CRACKED = { from: 0.4, after: 10, left: 0.45 };
/** Frozen, even iron breaks like thin marble, and nothing has a hold on anything. */
const FROZEN = { hardest: 52, left: 0.22, friction: 0.04 };
/** Ticks until timber has burned up, and until it has set light to what it touches. */
const BURNING = { ticks: 84, spreads: 34, reach: 0.14 };
/** An ember that lands no further than this from something that burns sets it on fire. */
const TINDER = 1.4;
/** What the abyss draws in is swallowed once it is this close to the mark. */
const ABYSS = { ticks: 84, mouth: 1.15, pull: 55 };
/** A thunderbolt lies buried for so many ticks before it bursts. */
const FUSE = 14;
/** Feathers rise for so many ticks before they look for gold, and may go around to reach it. */
const FEATHERS = { rise: 14, around: 3, up: 0.3, near: 1.2, speed: 26, turn: 0.22, blow: 42 };

export interface Pose {
  at: Vec;
  turn: Turn;
}

/** A block as it is now. `was` is a tick earlier, to draw what lies between the two. */
export interface Piece extends Pose {
  id: number;
  block: Block;
  was: Pose;
  /** Blocks that are pulled out are gone without having fallen. */
  state: 'whole' | 'gone';
  /** Has reached the ground, or come to rest below where everything stood. */
  fallen: boolean;
  /** Has had the first of the two blows that concrete takes. */
  cracked: boolean;
  frozen: boolean;
}

export interface Flying extends Pose {
  id: number;
  weapon: Weapon;
  was: Pose;
}

export type Happening =
  | { type: 'hit'; id: number; at: Vec; force: number }
  | {
      type: 'broke' | 'vanished' | 'taken' | 'crumbled' | 'burnt' | 'swallowed';
      id: number;
      at: Vec;
    }
  | { type: 'cracked' | 'loosened' | 'lit' | 'froze'; id: number; at: Vec }
  | { type: 'scored' | 'laurel' | 'fell'; id: number; at: Vec }
  | { type: 'burst'; id: number; at: Vec; radius: number }
  | { type: 'frost' | 'abyss' | 'thunder'; at: Vec; radius: number }
  | { type: 'bolt'; at: Vec; foot: Vec }
  | { type: 'quake' };

interface Bond {
  a: number;
  b: number;
  /** Where the two meet, as each of them sees it. */
  onA: Vec;
  onB: Vec;
  hold: (typeof HOLD)[keyof typeof HOLD];
  cap: number;
}

interface Body {
  rigid: Rapier.RigidBody;
  mass: number;
  velocity: Vec;
  spin: Vec;
}

interface Thrown extends Flying {
  rigid: Rapier.RigidBody;
  age: number;
  struck: boolean;
  heat: number;
  /** How it flew before whatever it struck. */
  velocity: Vec;
  /** What a spear has gone through, or the one block a feather or an ember is after. */
  met: number[];
  /** Where a feather goes first. */
  via: Vec | null;
}

let rapier: typeof Rapier | null = null;
let loading: Promise<void> | null = null;

/**
 * The physics engine is large, so it is only fetched once there is something to play. Everyone
 * waits for the same load: starting the engine twice pulls the memory from under the first.
 */
export function loadPhysics(): Promise<void> {
  loading ??= (async () => {
    const loaded = await import('@dimforge/rapier3d-compat');
    await loaded.init();
    rapier = loaded;
  })().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

const xyz = ([x, y, z]: Vec) => ({ x, y, z });
const from = ({ x, y, z }: Rapier.Vector): Vec => [x, y, z];

/** What stands in the arena and everything that happens to it, one sixtieth of a second a time. */
export class Arena {
  readonly pieces: readonly Piece[];
  readonly deck: number;
  readonly heart: number;
  private readonly engine: typeof Rapier;
  private readonly world: Rapier.World;
  private readonly queue: Rapier.EventQueue;
  private readonly bodies: (Body | null)[];
  private readonly owners = new Map<number, number>();
  private bonds: Bond[];
  private thrown: Thrown[] = [];
  private happenings: Happening[] = [];
  private quake: { left: number; at: Vec; along: Vec; strength: number } | null = null;
  private tug: { id: number; toward: Vec } | null = null;
  private buried: { left: number; at: Vec; heat: number } | null = null;
  private abyss: { left: number; at: Vec; radius: number; hunger: number } | null = null;
  /** Ticks left of what lies on the ground, and of what burns. */
  private readonly lying = new Map<number, number>();
  private readonly burning = new Map<number, { left: number; spreads: boolean }>();
  private readonly cracks = new Map<number, number>();
  private quiet: number = STILL.ticks;
  /** Where each piece was when it last got anywhere. */
  private readonly rests: Pose[];
  /** The spot each piece is on, and for how many ticks it has been moving there. */
  private readonly spots: { at: Vec; rocked: number }[];
  /** Sums of where the top of each piece was, for this spell of ticks and the last one. */
  private sums: { ticks: number; now: Vec[]; before: Vec[] | null; strides: number[] };
  private restless = 0;
  /** Ticks since it was made. */
  private age = 0;
  private count = 0;

  /**
   * `awake` lets blocks find their own balance at once. Given an arena from before, it carries on
   * from there, with only what is `near` enough to matter.
   */
  constructor(
    blocks: readonly Block[],
    awake = false,
    before?: Arena,
    near: (piece: Piece) => boolean = () => true,
  ) {
    if (!rapier) throw new Error('loadPhysics() must finish first');
    this.engine = rapier;
    this.world = new rapier.World({ x: 0, y: -GRAVITY, z: 0 });
    this.world.timestep = TICK;
    this.world.numSolverIterations = 6;
    this.queue = new rapier.EventQueue(true);
    this.deck = deckOf(blocks);
    this.heart = before?.heart ?? heartOf(blocks);
    this.pieces = blocks.map((block, id) => {
      const old = before?.pieces[id];
      const pose: Pose = old
        ? { at: old.at, turn: old.turn }
        : { at: block.at, turn: turnOf(block.turn) };
      return {
        id,
        block,
        ...pose,
        was: pose,
        state: old && !near(old) ? 'gone' : (old?.state ?? 'whole'),
        fallen: old?.fallen ?? false,
        cracked: old?.cracked ?? false,
        frozen: old?.frozen ?? false,
      };
    });

    const ground = this.world.createRigidBody(rapier.RigidBodyDesc.fixed());
    this.world.createCollider(
      rapier.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0).setFriction(1),
      ground,
    );
    this.rests = this.pieces.map(({ at, turn }) => ({ at, turn }));
    this.spots = this.pieces.map(({ at }) => ({ at, rocked: 0 }));
    this.sums = { ticks: 0, now: this.pieces.map(() => [0, 0, 0]), before: null, strides: [] };
    this.bodies = this.pieces.map((piece) =>
      piece.state === 'gone' ? null : this.embody(piece, awake),
    );
    for (const { id, state, fallen } of this.pieces) {
      if (fallen && state === 'whole') this.lying.set(id, LYING_FOR);
    }
    this.bonds = before ? before.bonds.map((bond) => ({ ...bond })) : this.bind(blocks);
    if (awake) this.quiet = 0;
    // Nothing can be looked for before the first step, which wakes what touches.
    this.world.step();
    if (!before && !awake) this.bodies.forEach((body) => body?.rigid.sleep());
  }

  get flying(): readonly Flying[] {
    return this.thrown;
  }

  /**
   * Whether a turn may end, although something may still be about to give way, slowly. What was
   * thrown and rolls about on the ground changes nothing any more, and neither does rubble.
   */
  get calm(): boolean {
    return (
      this.thrown.every((each) => each.struck && this.isPast(each)) &&
      !this.quake &&
      !this.abyss &&
      !this.buried &&
      !this.burning.size &&
      (this.quiet >= STILL.ticks || this.restless > STILL.longest)
    );
  }

  /** Whether something thrown lies too low to hit anything, or has all that stands behind it. */
  private isPast({ at, velocity: [vx, , vz], weapon }: Thrown): boolean {
    const { radius } = MISSILES[weapon as keyof typeof MISSILES];
    if (at[1] - radius < this.deck - 1.9) return true;
    return this.pieces.every(
      (piece) =>
        piece.state === 'gone' ||
        piece.fallen ||
        (piece.at[0] - at[0]) * vx + (piece.at[2] - at[2]) * vz < -Math.hypot(vx, vz),
    );
  }

  /** Whether the ground is clear again, too. */
  get settled(): boolean {
    return !this.thrown.length && !this.lying.size && this.calm;
  }

  /** Whether nothing moves at all any more, so that time makes no difference. */
  get asleep(): boolean {
    return this.settled && this.bodies.every((body) => !body || idle(body));
  }

  /** The same arena at this moment, to try something out in around one place. */
  fork([x, , z]: Vec): Arena {
    return new Arena(
      this.pieces.map(({ block }) => block),
      false,
      this,
      ({ at }) => Math.hypot(at[0] - x, at[2] - z) < 13,
    );
  }

  dispose(): void {
    this.world.free();
    this.queue.free();
  }

  throw(shot: Shot): void {
    this.rouse();
    const { weapon } = shot;
    if (isMissile(weapon)) this.hurl(shot, weapon);
    else if (weapon === 'bolt') this.strike(shot);
    else if (weapon === 'abyss') {
      const radius = abyssRadius(shot.heat);
      this.abyss = { left: ABYSS.ticks, at: shot.to, radius, hunger: abyssHunger(shot.heat) };
      this.happenings.push({ type: 'abyss', at: shot.to, radius });
    } else {
      const [x, , z] = minus(shot.to, shot.from);
      const length = Math.hypot(x, z) || 1;
      this.quake = {
        left: QUAKE.ticks,
        at: shot.to,
        along: [x / length, 0, z / length],
        strength: 30 + 50 * shot.heat,
      };
      this.happenings.push({ type: 'quake' });
    }
  }

  /** Pulls one block steadily along the ground plane until it is let go or out of the structure. */
  pull(id: number, toward: Vec): void {
    const length = Math.hypot(toward[0], toward[2]) || 1;
    this.tug = { id, toward: [toward[0] / length, 0, toward[2] / length] };
    this.rouse();
  }

  release(): void {
    this.tug = null;
  }

  step(): Happening[] {
    const { world } = this;
    for (const bond of this.bonds) this.cling(bond);
    this.bonds = this.bonds.filter(({ cap }) => cap > 0);
    this.shake();
    this.devour();
    this.thunder();
    this.seek();
    this.drag();
    world.step(this.queue);

    const blows = this.readBlows();
    let strays = 0;
    this.bodies.forEach((body, id) => {
      const piece = nth(this.pieces, id);
      if (!body || piece.block.kind === 'adamant') return;
      const blow = blows.get(id) ?? 0;
      if (body.rigid.isSleeping() && !blow) {
        piece.was = piece;
        nth(this.spots, id).rocked = 0;
        return;
      }
      this.follow(piece, body);
      if (strayOf(nth(this.rests, id), piece) > STILL.stray) {
        this.rests[id] = { at: piece.at, turn: piece.turn };
        if (!piece.fallen) strays++;
      }
      this.steady(piece, body);
      if (piece.block.shape === 'drum') brake(piece, body);
      this.judge(piece, body, blow);
    });
    this.track();
    this.burn();
    this.crumble();
    this.quiet = strays ? 0 : this.quiet + 1;
    this.restless++;
    this.lull();
    this.age++;
    return this.happenings.splice(0);
  }

  /** The nearest standing block that a line meets, and where. */
  look(
    start: Vec,
    toward: Vec,
    furthest = 200,
    past: readonly number[] = [],
  ): { id: number; at: Vec } | null {
    const ray = new this.engine.Ray(xyz(start), xyz(toward));
    const hit = this.world.castRay(
      ray,
      furthest,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      ({ handle }) => {
        const id = this.owners.get(handle);
        return id !== undefined && !past.includes(id);
      },
    );
    const id = hit && this.owners.get(hit.collider.handle);
    if (!hit || id === null || id === undefined) return null;
    return { id, at: from(ray.pointAt(hit.timeOfImpact)) };
  }

  /** Where everything a shot sends flying would land, if nothing moved until then. */
  foresee(shot: Shot): Vec[] {
    if (!isMissile(shot.weapon)) return [shot.to];
    const missile = MISSILES[shot.weapon];
    return velocitiesOf(shot, missile).map((velocity) => {
      const [x, rise, z] = velocity;
      let [at, y] = [shot.from, rise];
      for (let i = 0; i < 60; i++) {
        const step: Vec = [x / 20, y / 20, z / 20];
        const hit = this.look(at, step, 1);
        if (hit) return hit.at;
        const next = plus(at, step);
        if (next[1] <= 0) return scaled(plus(at, next), 0.5);
        at = next;
        y -= (GRAVITY * missile.gravity) / 20;
      }
      return at;
    });
  }

  /** With the tongs, only a block that something else rests on may be pulled. */
  isPullable(id: number): boolean {
    const piece = this.pieces[id];
    if (!piece || piece.state === 'gone' || piece.fallen || piece.block.kind === 'adamant') {
      return false;
    }
    const reach = reachOf(piece.block);
    return this.pieces.some(({ id: other, at, block, state, fallen }) => {
      if (other === id || state === 'gone' || fallen || block.kind === 'adamant') return false;
      const theirs = reachOf(block);
      const above = at[1] - theirs[1] - (piece.at[1] + reach[1]);
      return (
        Math.abs(above) < 0.12 &&
        Math.abs(at[0] - piece.at[0]) < reach[0] + theirs[0] - 0.1 &&
        Math.abs(at[2] - piece.at[2]) < reach[2] + theirs[2] - 0.1
      );
    });
  }

  /** What a shape is made of, with each part's share of its weight. */
  private partsOf(shape: Shape, size: Vec): { desc: Rapier.ColliderDesc; share: number }[] {
    if (shape !== 'vase' && shape !== 'brazier') {
      return [{ desc: this.shapeOf(shape, size), share: 1 }];
    }
    return turnedParts(shape, size).flatMap(({ corners, share }) => {
      const desc = this.engine.ColliderDesc.convexHull(corners);
      return desc ? [{ desc, share }] : [];
    });
  }

  private shapeOf(shape: Shape, size: Vec): Rapier.ColliderDesc {
    const { ColliderDesc } = this.engine;
    const [w, h, d] = size;
    if (shape === 'drum') {
      return ColliderDesc.roundCylinder(h / 2 - RIM, Math.min(w, d) / 2 - RIM, RIM);
    }
    const corners = cornersOf(shape, size);
    const hull = corners && ColliderDesc.convexHull(corners);
    return hull ?? ColliderDesc.cuboid(w / 2, h / 2, d / 2);
  }

  /** From 0 at the deck to 1 at twice the height of the heart. */
  private rise(height: number): number {
    return Math.min(1, Math.max(0, (height - this.deck) / (2 * (this.heart - this.deck) || 1)));
  }

  /** Low blocks weigh more for their size than high ones, which is what keeps them in place. */
  private ballast(height: number): number {
    const { low, heart, high } = BALLAST;
    const over = 2 * this.rise(height) - 1;
    return heart + (over < 0 ? heart - low : high - heart) * over;
  }

  private embody({ id, block, at, turn, fallen, frozen }: Piece, awake: boolean): Body {
    const { RigidBodyDesc } = this.engine;
    const fixed = block.kind === 'adamant';
    const mass = densityOf(block) * volumeOf(block);
    const rigid = this.world.createRigidBody(
      (fixed ? RigidBodyDesc.fixed() : RigidBodyDesc.dynamic())
        .setTranslation(...at)
        .setRotation({ x: turn[0], y: turn[1], z: turn[2], w: turn[3] })
        // Left to itself, the engine puts what teeters to sleep in the middle of its fall.
        .setCanSleep(false)
        .setSleeping(!awake && !fixed),
    );
    const weight = mass * (fallen ? 1 : this.ballast(block.at[1]));
    for (const { desc, share } of this.partsOf(block.shape, block.size)) {
      if (block.kind === 'fire') {
        desc
          .setActiveEvents(this.engine.ActiveEvents.CONTACT_FORCE_EVENTS)
          .setContactForceEventThreshold(0);
      }
      const collider = this.world.createCollider(
        desc
          .setMass(weight * share)
          .setFriction(frozen ? FROZEN.friction : MATTER[block.kind].friction)
          .setRestitution(0),
        rigid,
      );
      this.owners.set(collider.handle, id);
    }
    drag(rigid, fallen ? LYING : DRAG);
    return { rigid, mass, velocity: [0, 0, 0], spin: [0, 0, 0] };
  }

  private bind(blocks: readonly Block[]): Bond[] {
    const bonds: Bond[] = [];
    blocks.forEach((a, i) => {
      for (let j = i + 1; j < blocks.length; j++) {
        const b = nth(blocks, j);
        if (a.kind === 'adamant' && b.kind === 'adamant') continue;
        if (LOOSE.has(a.kind) || LOOSE.has(b.kind)) continue;
        const at = meeting(a, b);
        if (!at) continue;
        const weights = [a, b]
          .filter(({ kind }) => kind !== 'adamant')
          .map((each) => densityOf(each) * volumeOf(each) * GRAVITY);
        const hold = at[1] < this.heart ? HOLD.below : HOLD.above;
        bonds.push({
          a: i,
          b: j,
          onA: rotate(minus(at, a.at), turnOf(a.turn), true),
          onB: rotate(minus(at, b.at), turnOf(b.turn), true),
          hold,
          cap: Math.min(...weights) * hold.share,
        });
      }
    });
    return bonds;
  }

  /** Draws two neighbors back together, until they are too far apart to hold. */
  private cling(bond: Bond): void {
    const [a, b] = [this.bodies[bond.a], this.bodies[bond.b]];
    if (!a || !b) {
      bond.cap = 0;
      return;
    }
    if (idle(a) && idle(b)) return;
    if (this.tug && (this.tug.id === bond.a || this.tug.id === bond.b)) return;
    const [one, two] = [nth(this.pieces, bond.a), nth(this.pieces, bond.b)];
    const onA = plus(one.at, rotate(bond.onA, one.turn));
    const onB = plus(two.at, rotate(bond.onB, two.turn));
    const gap = minus(onB, onA);
    const distance = Math.hypot(...gap);
    const { reach, lean, stiffness, fades } = bond.hold;
    if (distance > reach || leanOf(one, two) > lean) {
      bond.cap = 0;
      return;
    }
    if (distance < 0.004) return;
    const lighter = Math.min(a.mass, b.mass);
    const most = bond.cap * (this.quake ? 0.1 : 1) * (fades ? 1 - distance / reach : 1);
    // It gives like a spring, and swallows some of the swing as anything real does.
    const apart = minus(paceNow(b, two.at, onB), paceNow(a, one.at, onA));
    const pull = plus(scaled(gap, stiffness * lighter), scaled(apart, GIVE * lighter));
    const strength = lengthOf(pull) || 1;
    const share = (Math.min(most, strength) / strength) * TICK;
    const push = (sign: number) => xyz(scaled(pull, share * sign));
    if (a.rigid.isDynamic()) a.rigid.applyImpulseAtPoint(push(1), xyz(onA), false);
    if (b.rigid.isDynamic()) b.rigid.applyImpulseAtPoint(push(-1), xyz(onB), false);
  }

  private hurl(shot: Shot, weapon: keyof typeof MISSILES): void {
    const { RigidBodyDesc, ColliderDesc, ActiveEvents } = this.engine;
    const missile = MISSILES[weapon];
    const picked = weapon === 'ember' ? this.tinder(shot.from, shot.to) : undefined;
    const prey = weapon === 'feathers' ? this.preyNear(shot.to) : picked ? [picked.id] : [];
    const most = weapon === 'feathers' ? Math.min(prey.length || 1, featherCount(shot.heat)) : 9;
    for (const [index, velocity] of velocitiesOf(shot, missile).slice(0, most).entries()) {
      const across = Math.hypot(velocity[0], velocity[2]) || 1;
      const turn = turnOf((Math.atan2(velocity[0], velocity[2]) * 180) / Math.PI);
      const spin = weapon === 'hammer' ? 11 : 0;
      const rigid = this.world.createRigidBody(
        RigidBodyDesc.dynamic()
          .setTranslation(...shot.from)
          .setRotation({ x: turn[0], y: turn[1], z: turn[2], w: turn[3] })
          .setLinvel(...velocity)
          .setAngvel({ x: (velocity[2] / across) * spin, y: 0, z: (-velocity[0] / across) * spin })
          .setGravityScale(missile.gravity)
          .setCcdEnabled(true),
      );
      const { radius } = missile;
      const shape =
        weapon === 'hammer'
          ? ColliderDesc.roundCuboid(radius * 0.55, radius * 0.55, radius * 0.9, 0.1)
          : ColliderDesc.ball(radius);
      this.world.createCollider(
        shape
          .setMass(missile.mass)
          // These find what is in their way by themselves.
          .setSensor(weapon === 'spear' || weapon === 'feathers' || weapon === 'ember')
          .setFriction(0.5)
          .setRestitution(0.1)
          .setActiveEvents(ActiveEvents.CONTACT_FORCE_EVENTS)
          .setContactForceEventThreshold(0),
        rigid,
      );
      const pose: Pose = { at: shot.from, turn };
      this.thrown.push({
        id: this.count++,
        weapon,
        rigid,
        ...pose,
        was: pose,
        age: 0,
        struck: false,
        heat: shot.heat,
        velocity,
        met: prey.slice(index, index + 1),
        via: null,
      });
    }
  }

  /** Lightning comes down on the mark, bores through what is under it and stays at the foot. */
  private strike({ to, heat }: Shot): void {
    const under = this.pieces
      .filter(({ id, at, block }) => {
        const reach = reachOf(block);
        return (
          this.bodies[id] &&
          block.kind !== 'adamant' &&
          Math.abs(at[0] - to[0]) < reach[0] + 0.3 &&
          Math.abs(at[2] - to[2]) < reach[2] + 0.3
        );
      })
      .sort((a, b) => b.at[1] - a.at[1])
      .slice(0, boltDepth(heat));
    const foot: Vec = [to[0], Math.min(to[1], under.at(-1)?.at[1] ?? to[1]), to[2]];
    this.happenings.push({ type: 'bolt', at: to, foot });
    this.buried = { left: FUSE, at: foot, heat };
    this.blast(to, 2 + heat * 1.6, 5 + heat * 7);
    for (const piece of under) {
      const body = this.bodies[piece.id];
      if (body) this.judge(piece, body, 40 + heat * 80);
    }
  }

  /** What the lightning left at the foot bursts, and breaks and throws up all that is around it. */
  private thunder(): void {
    if (!this.buried || this.buried.left-- > 0) return;
    const { at, heat } = this.buried;
    this.buried = null;
    const radius = thunderRadius(heat);
    this.happenings.push({ type: 'thunder', at, radius });
    this.blast(at, radius, 6 + heat * 7);
    for (const piece of this.pieces) {
      const body = this.bodies[piece.id];
      const near = 1 - lengthOf(minus(piece.at, at)) / radius;
      if (body && near > 0 && piece.block.kind !== 'adamant') {
        this.judge(piece, body, near * (20 + heat * 40));
      }
    }
  }

  /** Outward alike in every direction, and weaker the further away. */
  private blast(at: Vec, radius: number, speed: number): void {
    this.pieces.forEach((piece, id) => {
      const body = this.bodies[id];
      if (!body || piece.block.kind === 'adamant') return;
      const away = minus(piece.at, at);
      const distance = Math.hypot(...away);
      if (distance >= radius) return;
      const push = body.mass * speed * (1 - distance / radius) * 1.4;
      const scale = push / (distance || 1);
      body.rigid.applyImpulse(
        xyz([away[0] * scale, away[1] * scale + push * 0.15, away[2] * scale]),
        true,
      );
    });
  }

  private shake(): void {
    if (!this.quake) return;
    const { left, at, along, strength } = this.quake;
    const swell = Math.sin((left / QUAKE.ticks) * Math.PI);
    const wave = swell * Math.cos(left * QUAKE.pace) * strength * TICK;
    this.bodies.forEach((body, id) => {
      const piece = nth(this.pieces, id);
      if (!body?.rigid.isDynamic()) return;
      if (Math.hypot(piece.at[0] - at[0], piece.at[2] - at[2]) > QUAKE_RADIUS) return;
      const sway = QUAKE.foot + (QUAKE.top - QUAKE.foot) * this.rise(piece.at[1]);
      const push = body.rigid.mass() * wave * sway;
      body.rigid.applyImpulse({ x: along[0] * push, y: 0, z: along[2] * push }, true);
    });
    this.quake = left > 1 ? { ...this.quake, left: left - 1 } : null;
  }

  /** Draws everything near the mark into it, and swallows what gets there until it is full. */
  private devour(): void {
    if (!this.abyss) return;
    const { at, radius, left } = this.abyss;
    const swell = Math.min(1, (ABYSS.ticks - left) / 20);
    for (const piece of this.pieces) {
      const body = this.bodies[piece.id];
      if (!body?.rigid.isDynamic()) continue;
      const way = minus(at, piece.at);
      const distance = lengthOf(way);
      if (distance > radius) continue;
      if (distance < ABYSS.mouth && this.abyss.hunger > 0) {
        this.abyss.hunger--;
        this.swallow(piece);
        continue;
      }
      const pull = body.rigid.mass() * ABYSS.pull * swell * (1 - distance / radius / 2) * TICK;
      body.rigid.applyImpulse(xyz(scaled(way, pull / (distance || 1))), true);
    }
    this.abyss.left--;
    if (left <= 1) this.abyss = null;
  }

  private swallow(piece: Piece): void {
    const { kind } = piece.block;
    if (kind === 'fire') this.explode(piece);
    else if (kind === 'gold') this.remove(piece, 'scored');
    else if (kind === 'laurel') this.remove(piece, 'laurel');
    else if (kind === 'gorgon' || kind === 'eagle' || kind === 'hearth') {
      if (!piece.fallen) this.happenings.push({ type: 'fell', id: piece.id, at: piece.at });
      piece.fallen = true;
      this.remove(piece, null);
    } else this.remove(piece, 'swallowed');
  }

  /** What feathers look for, the closest to the mark first. */
  private preyNear(at: Vec): number[] {
    const away = (piece: Piece) => lengthOf(minus(piece.at, at));
    return this.pieces
      .filter(
        ({ state, fallen, block: { kind } }) =>
          state === 'whole' && !fallen && (kind === 'gold' || kind === 'eagle'),
      )
      .sort((a, b) => away(a) - away(b))
      .map(({ id }) => id);
  }

  /** Somewhere a feather can see what it is after from, or null if it sees it already. */
  private wayAround(start: Vec, prey: Piece): Vec | null {
    const sees = (place: Vec) => this.look(place, minus(prey.at, place), 1)?.id === prey.id;
    if (sees(start)) return null;
    const places: Vec[] = Array.from({ length: 8 }, (_, i) => {
      const angle = (i * Math.PI) / 4;
      const { around, up } = FEATHERS;
      return plus(prey.at, [Math.sin(angle) * around, up, Math.cos(angle) * around]);
    });
    const [closest] = [plus(prey.at, [0, FEATHERS.around, 0]), ...places]
      .filter(sees)
      .sort((a, b) => lengthOf(minus(a, start)) - lengthOf(minus(b, start)));
    return closest ?? null;
  }

  /** Feathers rise, and then come around whatever is in their way to what they are after. */
  private seek(): void {
    for (const each of this.thrown) {
      const prey = this.pieces[each.met[0] ?? -1];
      if (each.weapon !== 'feathers' || prey?.state !== 'whole') continue;
      if (each.age < FEATHERS.rise) continue;
      if (each.age === FEATHERS.rise) each.via = this.wayAround(each.at, prey);
      if (each.via && lengthOf(minus(each.via, each.at)) < FEATHERS.near) each.via = null;
      const way = minus(each.via ?? prey.at, each.at);
      const wanted = scaled(way, FEATHERS.speed / (lengthOf(way) || 1));
      const now = from(each.rigid.linvel());
      const turn = each.via || each.age < FEATHERS.rise * 2 ? FEATHERS.turn : 1;
      each.rigid.setLinvel(xyz(plus(now, scaled(minus(wanted, now), turn))), true);
    }
  }

  /** Whether a feather is still on its way: it strikes the first thing on its last stretch. */
  private alight(each: Thrown): boolean {
    if (each.via || each.age <= FEATHERS.rise) return true;
    const hit = this.look(each.was.at, minus(each.at, each.was.at), 1);
    if (!hit) return true;
    const body = this.bodies[hit.id];
    this.happenings.push({ type: 'hit', id: hit.id, at: hit.at, force: FEATHERS.blow });
    if (body) {
      body.rigid.applyImpulse(xyz(scaled(each.velocity, MISSILES.feathers.mass)), true);
      // The gold it was sent for is won, however firmly it stands.
      this.judge(nth(this.pieces, hit.id), body, hit.id === each.met[0] ? Infinity : FEATHERS.blow);
    }
    return false;
  }

  /** Runs a spear on through whatever it met on the way, until it has gone through enough. */
  private pierce(each: Thrown): boolean {
    const way = minus(each.at, each.was.at);
    const distance = lengthOf(way);
    if (!distance) return true;
    const toward = scaled(way, 1 / distance);
    for (;;) {
      const hit = this.look(each.was.at, toward, distance, each.met);
      if (!hit) return true;
      each.met.push(hit.id);
      const piece = nth(this.pieces, hit.id);
      const body = this.bodies[hit.id];
      this.happenings.push({ type: 'hit', id: hit.id, at: hit.at, force: 60 });
      if (!body || piece.block.kind === 'adamant') return false;
      body.rigid.applyImpulseAtPoint(xyz(scaled(toward, 9 + each.heat * 9)), xyz(hit.at), true);
      this.judge(piece, body, 60 + each.heat * 60);
      this.blast(hit.at, 1.7, 3 + each.heat * 5);
      if (piece.block.kind === 'bronze' || each.met.length >= spearDepth(each.heat)) return false;
    }
  }

  /** Whether an ember is still on its way to what it is to light, or to whatever else is there. */
  private drift(each: Thrown): boolean {
    const way = minus(each.at, each.was.at);
    const distance = lengthOf(way);
    if (!distance) return true;
    const hit = this.look(each.was.at, scaled(way, 1 / distance), distance);
    const chosen = this.pieces[each.met[0] ?? -1];
    if (hit) this.happenings.push({ type: 'hit', id: hit.id, at: hit.at, force: 1 });
    else if (each.at[1] > 0 && !(chosen && this.gapTo(chosen, each.at) < TINDER)) return true;
    this.land(hit ? { ...each, at: hit.at } : each);
    return false;
  }

  /** What the frost and the ember do where they land. */
  private land({ weapon, at, heat, met }: Thrown): void {
    if (weapon === 'winter') {
      const radius = frostRadius(heat);
      this.happenings.push({ type: 'frost', at, radius });
      for (const piece of this.pieces) {
        if (piece.block.kind !== 'adamant' && lengthOf(minus(piece.at, at)) < radius) {
          this.freeze(piece);
        }
      }
      this.blast(at, radius * 1.3, 6);
      return;
    }
    const chosen = met[0] === undefined ? undefined : nth(this.pieces, met[0]);
    // What was picked may have shifted a little since.
    const isNear = chosen && this.burns(chosen) && this.gapTo(chosen, at) < TINDER * 2;
    const piece = isNear ? chosen : this.tinderNear(at);
    if (piece?.block.kind === 'fire') this.explode(piece);
    else if (piece) this.ignite(piece, true);
  }

  /** What an ember thrown from one place at another sets on fire. */
  tinder(start: Vec, to: Vec): Piece | undefined {
    const hit = this.look(start, minus(to, start));
    if (!hit) return this.tinderNear(to);
    const struck = nth(this.pieces, hit.id);
    return this.burns(struck) ? struck : this.tinderNear(hit.at);
  }

  /** Whether anything is left that an ember could set on fire. */
  get hasTinder(): boolean {
    return this.pieces.some((piece) => this.burns(piece));
  }

  private burns({ id, block: { kind } }: Piece): boolean {
    return !!this.bodies[id] && !this.burning.has(id) && (kind === 'timber' || kind === 'fire');
  }

  private tinderNear(at: Vec): Piece | undefined {
    return this.pieces
      .filter((piece) => this.burns(piece))
      .map((piece) => ({ piece, away: this.gapTo(piece, at) }))
      .filter(({ away }) => away < TINDER)
      .sort((a, b) => a.away - b.away)[0]?.piece;
  }

  /** How far a place is from the outside of a block. */
  private gapTo({ at, block }: Piece, [x, y, z]: Vec): number {
    const [w, h, d] = reachOf(block);
    return Math.hypot(
      Math.max(0, Math.abs(x - at[0]) - w),
      Math.max(0, Math.abs(y - at[1]) - h),
      Math.max(0, Math.abs(z - at[2]) - d),
    );
  }

  private freeze(piece: Piece): void {
    const body = this.bodies[piece.id];
    if (!body || piece.frozen) return;
    piece.frozen = true;
    this.burning.delete(piece.id);
    for (const part of collidersOf(body.rigid)) part.setFriction(FROZEN.friction);
    this.letGo(piece.id);
    this.happenings.push({ type: 'froze', id: piece.id, at: piece.at });
  }

  private letGo(id: number): void {
    for (const bond of this.bonds) if (bond.a === id || bond.b === id) bond.cap = 0;
  }

  private ignite(piece: Piece, spreads: boolean): void {
    if (this.burning.has(piece.id) || !this.bodies[piece.id]) return;
    this.burning.set(piece.id, { left: BURNING.ticks, spreads });
    this.happenings.push({ type: 'lit', id: piece.id, at: piece.at });
  }

  /** Fire runs once from what was lit to the timber, the pots and the mist that touch it. */
  private burn(): void {
    for (const [id, { left, spreads }] of [...this.burning]) {
      const piece = nth(this.pieces, id);
      if (!this.bodies[id]) this.burning.delete(id);
      else if (left > 0) this.burning.set(id, { left: left - 1, spreads });
      else {
        this.burning.delete(id);
        this.remove(piece, 'burnt');
      }
      if (!spreads || left !== BURNING.ticks - BURNING.spreads) continue;
      const reach = reachOf(piece.block);
      for (const other of this.pieces) {
        if (other === piece || !this.bodies[other.id]) continue;
        const theirs = reachOf(other.block);
        const touches = ([0, 1, 2] as const).every(
          (axis) =>
            Math.abs(other.at[axis] - piece.at[axis]) < reach[axis] + theirs[axis] + BURNING.reach,
        );
        if (!touches) continue;
        if (other.block.kind === 'timber') this.ignite(other, false);
        else if (other.block.kind === 'fire') this.explode(other);
        else if (other.block.kind === 'mist') this.remove(other, 'vanished');
      }
    }
  }

  /** Nothing stays on the ground for long. */
  private crumble(): void {
    for (const [id, left] of [...this.lying]) {
      if (!this.bodies[id]) this.lying.delete(id);
      else if (left > 0) this.lying.set(id, left - 1);
      else {
        this.lying.delete(id);
        this.remove(nth(this.pieces, id), 'crumbled');
      }
    }
  }

  private drag(): void {
    const body = this.tug && this.bodies[this.tug.id];
    if (!this.tug || !body) return;
    const { x, z } = body.rigid.linvel();
    const { toward } = this.tug;
    const gain = body.rigid.mass() * 0.35;
    const most = body.rigid.mass() * GRAVITY * 16 * TICK;
    const short = [toward[0] * TUG_SPEED - x, toward[2] * TUG_SPEED - z] as const;
    const wanted = Math.hypot(...short) * gain * 8 || 1;
    const scale = (Math.min(most, wanted) / wanted) * gain * 8;
    body.rigid.applyImpulse({ x: short[0] * scale, y: 0, z: short[1] * scale }, true);
    const piece = nth(this.pieces, this.tug.id);
    if (Math.hypot(piece.at[0] - piece.block.at[0], piece.at[2] - piece.block.at[2]) > 2.6) {
      this.remove(piece, 'taken');
      this.tug = null;
    }
  }

  /** Takes the swing out of what only rocks on the spot. */
  private steady({ id, at, fallen }: Piece, { rigid }: Body): void {
    if (fallen) return;
    const spot = nth(this.spots, id);
    if (lengthOf(minus(at, spot.at)) > ROCKING.spot) {
      this.spots[id] = { at, rocked: 0 };
      drag(rigid, DRAG);
    } else if (++spot.rocked === ROCKING.after) drag(rigid, ROCKING.drag);
  }

  /** Puts everything to sleep once it only trembles, and nothing is about to give way. */
  private lull(): void {
    if (this.asleep) return;
    const { sums } = this;
    this.pieces.forEach(({ id, at, turn }) => {
      // The top of a piece moves when it leans, even if its middle does not.
      sums.now[id] = plus(nth(sums.now, id), plus(at, rotate([0, 1, 0], turn)));
    });
    if (++sums.ticks < TREMBLE.spell) return;
    const { now, before } = sums;
    const strides = now.map((sum, id) =>
      !this.bodies[id] ? 0 : before ? lengthOf(minus(sum, nth(before, id))) / sums.ticks : Infinity,
    );
    const isGoing = (stride: number, id: number) =>
      stride > TREMBLE.creep ||
      (stride > TREMBLE.stray && stride > (sums.strides[id] ?? 0) * TREMBLE.faster);
    if (this.settled && !strides.some(isGoing)) this.bodies.forEach((body) => body?.rigid.sleep());
    this.sums = { ticks: 0, now: this.pieces.map(() => [0, 0, 0]), before: now, strides };
  }

  /** Something is about to happen, so everything moves freely again. */
  private rouse(): void {
    this.sums = { ticks: 0, now: this.pieces.map(() => [0, 0, 0]), before: null, strides: [] };
    this.quiet = 0;
    this.restless = 0;
    this.pieces.forEach(({ id, at, fallen }) => {
      this.spots[id] = { at, rocked: 0 };
      const body = this.bodies[id];
      if (!body?.rigid.isDynamic()) return;
      if (!fallen) drag(body.rigid, DRAG);
      // Together, because what sleeps is not told when what it stands on drops away.
      body.rigid.wakeUp();
    });
  }

  /** How hard each block was struck by something thrown, over and above being leaned on. */
  private readBlows(): Map<number, number> {
    const blows = new Map<number, number>();
    const landed = new Set<Thrown>();
    this.queue.drainContactForceEvents((event) => {
      const [one, two] = [event.collider1(), event.collider2()];
      const id = this.owners.get(one) ?? this.owners.get(two);
      const thrown = this.thrown.find(({ rigid }) => {
        const own = rigid.collider(0).handle;
        return own === one || own === two;
      });
      if (!thrown) {
        this.collide(event, blows);
        return;
      }
      if (thrown.weapon === 'winter') landed.add(thrown);
      if (id === undefined) {
        thrown.struck = true;
        return;
      }
      const missile = MISSILES[thrown.weapon as keyof typeof MISSILES];
      const blow = event.totalForceMagnitude() * TICK * missile.bite;
      if (!thrown.struck || blow > 6) {
        this.happenings.push({ type: 'hit', id, at: thrown.at, force: blow });
      }
      if (nth(this.pieces, id).block.kind === 'bronze' && !thrown.struck) {
        // Bronze throws back what hits it, a little upward.
        const [x, y, z] = scaled(thrown.velocity, -0.7);
        thrown.rigid.setLinvel({ x, y: Math.abs(y) + 4, z }, true);
      }
      thrown.struck = true;
      thrown.rigid.setGravityScale(missile.spent, false);
      blows.set(id, (blows.get(id) ?? 0) + blow);
    });
    for (const each of landed) {
      this.land(each);
      each.age = MISSILE_LIFE;
    }
    return blows;
  }

  /** Sets off Greek fire that another block crashed into, or that crashed into another block. */
  private collide(event: Rapier.TempContactForceEvent, blows: Map<number, number>): void {
    const ids = [this.owners.get(event.collider1()), this.owners.get(event.collider2())];
    const [one, two] = ids.map((id) => (id === undefined ? null : this.bodies[id]));
    const fires = ids.filter((id) => id !== undefined && this.pieces[id]?.block.kind === 'fire');
    const [fire] = fires;
    if (!one || !two || fire === undefined) return;
    const { at } = nth(this.pieces, fire);
    // The step has already stopped them, so what counts is how fast they were before it.
    const [paceOne, paceTwo] = [one, two].map((body, i) =>
      paceAt(body.velocity, body.spin, minus(at, nth(this.pieces, nth(ids, i) ?? 0).at)),
    );
    if (!paceOne || !paceTwo) return;
    const [x, y, z] = minus(paceOne, paceTwo);
    const way = event.maxForceDirection();
    if (Math.abs(x * way.x + y * way.y + z * way.z) < CRASH) return;
    for (const id of fires) if (id !== undefined) blows.set(id, Infinity);
  }

  /** Brings a piece up to date with its body. */
  private follow(piece: Piece, body: Body): void {
    const { x, y, z, w } = body.rigid.rotation();
    piece.was = { at: piece.at, turn: piece.turn };
    piece.at = from(body.rigid.translation());
    piece.turn = [x, y, z, w];
  }

  private judge(piece: Piece, body: Body, blow: number): void {
    const { block } = piece;
    const velocity = from(body.rigid.linvel());
    const jolt = minus(velocity, body.velocity);
    body.velocity = velocity;
    body.spin = from(body.rigid.angvel());
    const knock = Math.max(0, Math.hypot(jolt[0], jolt[1] + GRAVITY * TICK, jolt[2])) * body.mass;
    const footing = Math.max(0, 1 - 2 * this.rise(block.at[1]));
    const limit = this.hardness(piece) * (1 + (FOOTING - 1) * footing);

    const hardest = Math.max(blow, knock);
    if (block.kind === 'mist' && blow) this.remove(piece, 'vanished');
    else if (block.kind === 'gold' && blow >= limit) this.remove(piece, 'scored');
    else if (block.kind === 'laurel' && blow >= limit) this.remove(piece, 'laurel');
    else if (block.kind === 'fire' && hardest >= limit) this.explode(piece);
    else if (BREAKS.has(block.kind) && hardest >= limit) this.shatter(piece);
    else if (this.cracksAt(piece, blow)) this.crack(piece);

    if (piece.fallen || !this.bodies[piece.id]) return;
    const low = piece.at[1] - halfHeight(piece);
    const resting = lengthOf(velocity) < 0.6 && piece.at[1] < this.deck - 0.1;
    if (low > 0.2 && !resting) return;
    piece.fallen = true;
    drag(body.rigid, LYING);
    if (block.kind === 'gold') this.remove(piece, 'scored');
    else if (block.kind === 'laurel') this.remove(piece, 'laurel');
    else if (block.kind === 'fire') this.explode(piece);
    else {
      this.happenings.push({ type: 'fell', id: piece.id, at: piece.at });
      if (block.kind === 'gorgon') this.remove(piece, null);
      else this.lying.set(piece.id, LYING_FOR);
    }
  }

  /** The blow that breaks a block as it is now. */
  private hardness({ block, cracked, frozen }: Piece): number {
    const whole = toughnessOf(block);
    if (frozen && BREAKS.has(block.kind)) {
      return Math.min(whole, FROZEN.hardest * Math.sqrt(volumeOf(block))) * FROZEN.left;
    }
    return whole * (cracked ? CRACKED.left : 1);
  }

  private cracksAt({ block, cracked, frozen }: Piece, blow: number): boolean {
    if (block.kind !== 'concrete' || cracked || frozen) return false;
    return blow >= toughnessOf(block) * CRACKED.from;
  }

  private crack(piece: Piece): void {
    piece.cracked = true;
    this.cracks.set(piece.id, this.age);
    this.happenings.push({ type: 'cracked', id: piece.id, at: piece.at });
  }

  /** Breaks a block, unless it is concrete that has not been cracked before. */
  private shatter(piece: Piece): void {
    const { id, at, block } = piece;
    if (block.kind === 'concrete' && !piece.frozen) {
      const since = this.age - (this.cracks.get(id) ?? this.age);
      if (!piece.cracked) {
        this.crack(piece);
        return;
      }
      if (this.cracks.has(id) && since < CRACKED.after) return;
    }
    if (block.kind === 'keystone') {
      // Whatever it held between its sides has nothing to lean on any more.
      for (const { a, b } of this.bonds.filter((bond) => bond.a === id || bond.b === id)) {
        this.letGo(a === id ? b : a);
      }
      this.happenings.push({ type: 'loosened', id, at });
    }
    this.remove(piece, 'broke');
  }

  private explode(piece: Piece): void {
    const size = Math.cbrt(volumeOf(piece.block));
    const radius = 2.2 + size * 1.7;
    this.remove(piece, null);
    this.happenings.push({ type: 'burst', id: piece.id, at: piece.at, radius });
    this.blast(piece.at, radius, 11 + size * 6);
  }

  private remove(
    piece: Piece,
    as: Exclude<Extract<Happening, { id: number }>['type'], 'hit' | 'burst'> | null,
  ): void {
    const body = this.bodies[piece.id];
    if (!body) return;
    for (const { handle } of collidersOf(body.rigid)) this.owners.delete(handle);
    this.world.removeRigidBody(body.rigid);
    this.bodies[piece.id] = null;
    piece.state = 'gone';
    // Whatever stood on it is about to fall, however still it was until now.
    if (as !== 'crumbled') this.quiet = 0;
    if (as) this.happenings.push({ type: as, id: piece.id, at: piece.at });
  }

  private track(): void {
    this.thrown = this.thrown.filter((each) => {
      const { x, y, z, w } = each.rigid.rotation();
      each.was = { at: each.at, turn: each.turn };
      each.at = from(each.rigid.translation());
      each.turn = [x, y, z, w];
      each.age++;
      if (each.weapon === 'spear' && !this.pierce(each)) each.age = MISSILE_LIFE;
      if (each.weapon === 'feathers' && !this.alight(each)) each.age = MISSILE_LIFE;
      if (each.weapon === 'ember' && !this.drift(each)) each.age = MISSILE_LIFE;
      each.velocity = from(each.rigid.linvel());
      const { x: vx, y: vy, z: vz } = each.rigid.linvel();
      const spent = each.struck && Math.hypot(vx, vy, vz) < 0.8;
      const life = each.weapon === 'arrows' ? ARROW_LIFE : MISSILE_LIFE;
      if (each.age < life && !spent && Math.hypot(...each.at) < 90) return true;
      this.world.removeRigidBody(each.rigid);
      return false;
    });
  }
}

/** What breaks when it is struck or dropped hard enough. Iron and bronze only do when frozen. */
const BREAKS: ReadonlySet<Kind> = new Set([
  'timber',
  'marble',
  'iron',
  'concrete',
  'bronze',
  'keystone',
]);

/** How far something got, with a share for how far it turned. */
function strayOf(before: Pose, now: Pose): number {
  const alike = before.turn.reduce((sum, part, axis) => sum + part * nth(now.turn, axis), 0);
  return lengthOf(minus(now.at, before.at)) + 0.6 * Math.sqrt(Math.max(0, 1 - alike ** 2));
}

/** How far the middle of a piece is above the ground at least, once it lies there. */
function halfHeight({ block: { shape, size }, turn }: Piece): number {
  if (shape !== 'drum') return Math.min(...size) / 2;
  // A drum on its side goes on rolling, and is as high as it is wide.
  const upright = Math.min(1, Math.abs(rotate([0, 1, 0], turn)[1]));
  return (size[1] * upright + Math.min(size[0], size[2]) * Math.sqrt(1 - upright ** 2)) / 2;
}

/** Slows a rolling drum down as any floor would. Without it, one never stops on a level deck. */
function brake({ turn }: Piece, { rigid }: Body): void {
  const { x, y, z } = rigid.linvel();
  const pace = Math.hypot(x, z);
  if (!pace || Math.abs(y) > 0.3 || Math.abs(rotate([0, 1, 0], turn)[1]) > 0.2) return;
  const left = Math.max(0, 1 - (ROLLING * TICK) / pace);
  const spin = rigid.angvel();
  rigid.setLinvel({ x: x * left, y, z: z * left }, false);
  rigid.setAngvel({ x: spin.x * left, y: spin.y * left, z: spin.z * left }, false);
}

/** The degrees between what was up for each of two pieces. */
function leanOf(one: Pose, two: Pose): number {
  const [x, y, z] = rotate([0, 1, 0], one.turn);
  const [a, b, c] = rotate([0, 1, 0], two.turn);
  return (Math.acos(Math.min(1, x * a + y * b + z * c)) * 180) / Math.PI;
}

/** How fast a body moves at one place on it, so far from its middle. */
function paceAt(velocity: Vec, [a, b, c]: Vec, [x, y, z]: Vec): Vec {
  return plus(velocity, [b * z - c * y, c * x - a * z, a * y - b * x]);
}

const paceNow = ({ rigid }: Body, middle: Vec, at: Vec) =>
  paceAt(from(rigid.linvel()), from(rigid.angvel()), minus(at, middle));

const collidersOf = (rigid: Rapier.RigidBody) =>
  Array.from({ length: rigid.numColliders() }, (_, i) => rigid.collider(i));

const idle = ({ rigid }: Body) => rigid.isSleeping() || rigid.isFixed();

function drag(rigid: Rapier.RigidBody, { speed, spin }: { speed: number; spin: number }): void {
  rigid.setLinearDamping(speed);
  rigid.setAngularDamping(spin);
}
