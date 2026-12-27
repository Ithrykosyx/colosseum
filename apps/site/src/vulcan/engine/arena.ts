import type * as Rapier from '@dimforge/rapier3d-compat';
import {
  deckOf,
  densityOf,
  heartOf,
  MATTER,
  toughnessOf,
  volumeOf,
  type Block,
  type Shape,
  type Vec,
} from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import {
  GRAVITY,
  isMissile,
  MISSILES,
  velocitiesOf,
  type Shot,
  type Weapon,
} from '@/vulcan/engine/weapons';

export const TICK = 1 / 60;

/** How firmly neighbors cling, as a share of the lighter one's weight, by height over the heart. */
const CLING = { below: 5, above: 0.9 };
/** Neighbors that have been pulled this far apart let go of each other for good. */
const REACH = 0.22;
const STIFFNESS = 260;
/** How many times as heavy the lowest and highest blocks are as what they are made of. */
const BALLAST = { low: 2.8, high: 0.8 };
/** How much harder the lowest blocks are to break. It fades to nothing at the heart. */
const FOOTING = 2;

const MISSILE_LIFE = 260;
/** A quake sways what is within its radius of the mark, and the top of it more than the foot. */
const QUAKE = { ticks: 110, radius: 9, pace: 0.22, foot: 0.3, top: 2.2 };
/** Everything has come to rest once nothing moved faster than this for this many ticks. */
const STILL = { speed: 0.16, ticks: 24, longest: 900 };
/** After so many ticks what still rocks is slowed more and more, or it could go on for ages. */
const TIRING = { after: 240, spin: 0.1, speed: 0.015 };
const DRAG = { speed: 0.05, spin: 0.35 };
/** What lies on the ground stays there instead of rolling about. */
const LYING = { speed: 1.6, spin: 3 };
const TUG_SPEED = 1.5;

type Turn = readonly [x: number, y: number, z: number, w: number];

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
}

export interface Flying extends Pose {
  id: number;
  weapon: Weapon;
  was: Pose;
}

export type Happening =
  | { type: 'hit'; id: number; at: Vec; force: number }
  | { type: 'broke' | 'vanished' | 'taken'; id: number; at: Vec }
  | { type: 'scored' | 'fell'; id: number; at: Vec }
  | { type: 'burst'; id: number; at: Vec; radius: number }
  | { type: 'bolt'; at: Vec }
  | { type: 'quake' };

interface Bond {
  a: number;
  b: number;
  /** Where the two meet, as each of them sees it. */
  onA: Vec;
  onB: Vec;
  cap: number;
}

interface Body {
  rigid: Rapier.RigidBody;
  mass: number;
  velocity: Vec;
}

interface Thrown extends Flying {
  rigid: Rapier.RigidBody;
  age: number;
  struck: boolean;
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

const turnOf = (degrees: number): Turn => {
  const half = (degrees * Math.PI) / 360;
  return [0, Math.sin(half), 0, Math.cos(half)];
};

/** Turns a direction, or turns it back. */
function rotate([x, y, z]: Vec, [a, b, c, w]: Turn, back = false): Vec {
  const [i, j, k] = back ? [-a, -b, -c] : [a, b, c];
  const [tx, ty, tz] = [2 * (j * z - k * y), 2 * (k * x - i * z), 2 * (i * y - j * x)];
  return [x + w * tx + j * tz - k * ty, y + w * ty + k * tx - i * tz, z + w * tz + i * ty - j * tx];
}

const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scaled = ([x, y, z]: Vec, by: number): Vec => [x * by, y * by, z * by];
const xyz = ([x, y, z]: Vec) => ({ x, y, z });
const from = ({ x, y, z }: Rapier.Vector): Vec => [x, y, z];

/** The half of the space a block takes up along each axis. */
function reachOf({ size: [w, h, d], turn }: Block): Vec {
  const angle = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  return [(w * cos + d * sin) / 2, h / 2, (w * sin + d * cos) / 2];
}

/** The middle of where two blocks touch, or null if they do not. */
export function meeting(a: Block, b: Block): Vec | null {
  const [reachA, reachB] = [reachOf(a), reachOf(b)];
  const middle: number[] = [];
  let apart = 0;
  for (const axis of [0, 1, 2] as const) {
    const low = Math.max(a.at[axis] - reachA[axis], b.at[axis] - reachB[axis]);
    const high = Math.min(a.at[axis] + reachA[axis], b.at[axis] + reachB[axis]);
    if (high - low < -0.03) return null;
    // Sharing only an edge is not touching.
    if (high - low < 0.06) apart++;
    middle.push((low + high) / 2);
  }
  return apart > 1 ? null : [nth(middle, 0), nth(middle, 1), nth(middle, 2)];
}

export function wedgeCorners([w, h, d]: Vec): Float32Array {
  const [x, y, z] = [w / 2, h / 2, d / 2];
  return new Float32Array([-x, -y, -z, x, -y, -z, 0, y, -z, -x, -y, z, x, -y, z, 0, y, z]);
}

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
  private quiet: number = STILL.ticks;
  private restless = 0;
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
      };
    });

    const ground = this.world.createRigidBody(rapier.RigidBodyDesc.fixed());
    this.world.createCollider(
      rapier.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0).setFriction(1),
      ground,
    );
    this.bodies = this.pieces.map((piece) =>
      piece.state === 'gone' ? null : this.embody(piece, awake),
    );
    this.bonds = before ? before.bonds.map((bond) => ({ ...bond })) : this.bind(blocks);
    if (awake) this.quiet = 0;
    // Nothing can be looked for before the first step.
    this.world.step();
  }

  get flying(): readonly Flying[] {
    return this.thrown;
  }

  get settled(): boolean {
    return (
      !this.thrown.length &&
      !this.quake &&
      (this.quiet >= STILL.ticks || this.restless > STILL.longest)
    );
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
    else {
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
    this.drag();
    this.tire();
    world.step(this.queue);

    const blows = this.readBlows();
    let fastest = 0;
    this.bodies.forEach((body, id) => {
      const piece = nth(this.pieces, id);
      if (!body || piece.block.kind === 'adamant') return;
      const blow = blows.get(id) ?? 0;
      if (body.rigid.isSleeping() && !blow) {
        piece.was = piece;
        return;
      }
      fastest = Math.max(fastest, this.follow(piece, body));
      this.judge(piece, body, blow);
    });
    this.track();
    this.quiet = fastest < STILL.speed ? this.quiet + 1 : 0;
    this.restless++;
    return this.happenings.splice(0);
  }

  /** The nearest standing block that a line meets, and where. */
  look(start: Vec, toward: Vec): { id: number; at: Vec; normal: Vec } | null {
    const ray = new this.engine.Ray(xyz(start), xyz(toward));
    const hit = this.world.castRayAndGetNormal(
      ray,
      200,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (each) => this.owners.has(each.handle),
    );
    if (!hit) return null;
    return {
      id: this.owners.get(hit.collider.handle) ?? -1,
      at: from(ray.pointAt(hit.timeOfImpact)),
      normal: from(hit.normal),
    };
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

  private shapeOf(shape: Shape, size: Vec): Rapier.ColliderDesc {
    const { ColliderDesc } = this.engine;
    const [w, h, d] = size;
    if (shape === 'drum') return ColliderDesc.cylinder(h / 2, Math.min(w, d) / 2);
    const hull = shape === 'wedge' ? ColliderDesc.convexHull(wedgeCorners(size)) : null;
    return hull ?? ColliderDesc.cuboid(w / 2, h / 2, d / 2);
  }

  /** From 0 at the deck to 1 at twice the height of the heart. */
  private rise(height: number): number {
    return Math.min(1, Math.max(0, (height - this.deck) / (2 * (this.heart - this.deck) || 1)));
  }

  /** Low blocks weigh more for their size than high ones, which is what keeps them in place. */
  private ballast(height: number): number {
    return BALLAST.low + (BALLAST.high - BALLAST.low) * this.rise(height);
  }

  private embody({ id, block, at, turn, fallen }: Piece, awake: boolean): Body {
    const { RigidBodyDesc } = this.engine;
    const fixed = block.kind === 'adamant';
    const mass = densityOf(block) * volumeOf(block);
    const rigid = this.world.createRigidBody(
      (fixed ? RigidBodyDesc.fixed() : RigidBodyDesc.dynamic())
        .setTranslation(...at)
        .setRotation({ x: turn[0], y: turn[1], z: turn[2], w: turn[3] })
        .setSleeping(!awake && !fixed),
    );
    const collider = this.world.createCollider(
      this.shapeOf(block.shape, block.size)
        .setMass(mass * (fallen ? 1 : this.ballast(block.at[1])))
        .setFriction(MATTER[block.kind].friction)
        .setRestitution(0),
      rigid,
    );
    this.owners.set(collider.handle, id);
    slow(rigid, fallen);
    return { rigid, mass, velocity: [0, 0, 0] };
  }

  private bind(blocks: readonly Block[]): Bond[] {
    const bonds: Bond[] = [];
    blocks.forEach((a, i) => {
      for (let j = i + 1; j < blocks.length; j++) {
        const b = nth(blocks, j);
        if (a.kind === 'adamant' && b.kind === 'adamant') continue;
        const at = meeting(a, b);
        if (!at) continue;
        const weights = [a, b]
          .filter(({ kind }) => kind !== 'adamant')
          .map((each) => densityOf(each) * volumeOf(each) * GRAVITY);
        const share = at[1] < this.heart ? CLING.below : CLING.above;
        bonds.push({
          a: i,
          b: j,
          onA: rotate(minus(at, a.at), turnOf(a.turn), true),
          onB: rotate(minus(at, b.at), turnOf(b.turn), true),
          cap: Math.min(...weights) * share,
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
    if (distance > REACH) {
      bond.cap = 0;
      return;
    }
    if (distance < 0.004) return;
    const lighter = Math.min(a.mass, b.mass);
    const loose = this.quake ? 0.1 : 1;
    const force = Math.min(bond.cap * loose, STIFFNESS * lighter * distance) * TICK;
    const push = (sign: number) => xyz(scaled(gap, (force * sign) / distance));
    if (a.rigid.isDynamic()) a.rigid.applyImpulseAtPoint(push(1), xyz(onA), false);
    if (b.rigid.isDynamic()) b.rigid.applyImpulseAtPoint(push(-1), xyz(onB), false);
  }

  private hurl(shot: Shot, weapon: keyof typeof MISSILES): void {
    const { RigidBodyDesc, ColliderDesc, ActiveEvents } = this.engine;
    const missile = MISSILES[weapon];
    for (const velocity of velocitiesOf(shot, missile)) {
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
      });
    }
  }

  /** Lightning comes down on the mark and goes through what is under it. */
  private strike({ to, heat }: Shot): void {
    this.happenings.push({ type: 'bolt', at: to });
    const under = this.pieces
      .filter(({ id, at, block }) => {
        const reach = reachOf(block);
        return (
          this.bodies[id] &&
          block.kind !== 'adamant' &&
          Math.abs(at[0] - to[0]) < reach[0] + 0.1 &&
          Math.abs(at[2] - to[2]) < reach[2] + 0.1
        );
      })
      .sort((a, b) => b.at[1] - a.at[1])
      .slice(0, 2 + Math.round(heat * 2));
    this.blast(to, 2 + heat * 1.6, 5 + heat * 7);
    for (const piece of under) {
      const body = this.bodies[piece.id];
      if (body) this.judge(piece, body, 20 + heat * 60);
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
      if (Math.hypot(piece.at[0] - at[0], piece.at[2] - at[2]) > QUAKE.radius) return;
      const sway = QUAKE.foot + (QUAKE.top - QUAKE.foot) * this.rise(piece.at[1]);
      const push = body.rigid.mass() * wave * sway;
      body.rigid.applyImpulse({ x: along[0] * push, y: 0, z: along[2] * push }, true);
    });
    this.quake = left > 1 ? { ...this.quake, left: left - 1 } : null;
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

  private tire(): void {
    if (this.restless <= TIRING.after) return;
    this.bodies.forEach((body, id) => {
      if (!body || body.rigid.isSleeping()) return;
      slow(body.rigid, nth(this.pieces, id).fallen, this.restless - TIRING.after);
    });
  }

  /** Something is about to happen, so everything moves freely again. */
  private rouse(): void {
    this.quiet = 0;
    if (this.restless > TIRING.after) {
      this.bodies.forEach((body, id) => {
        if (body) slow(body.rigid, nth(this.pieces, id).fallen);
      });
    }
    this.restless = 0;
  }

  /** How hard each block was struck by something thrown, over and above being leaned on. */
  private readBlows(): Map<number, number> {
    const blows = new Map<number, number>();
    this.queue.drainContactForceEvents((event) => {
      const [one, two] = [event.collider1(), event.collider2()];
      const id = this.owners.get(one) ?? this.owners.get(two);
      const thrown = this.thrown.find(({ rigid }) => {
        const own = rigid.collider(0).handle;
        return own === one || own === two;
      });
      if (!thrown) return;
      if (id === undefined) {
        thrown.struck = true;
        return;
      }
      const missile = MISSILES[thrown.weapon as keyof typeof MISSILES];
      const blow = event.totalForceMagnitude() * TICK * missile.bite;
      if (!thrown.struck || blow > 6) {
        this.happenings.push({ type: 'hit', id, at: thrown.at, force: blow });
      }
      thrown.struck = true;
      thrown.rigid.setGravityScale(thrown.weapon === 'moon' ? 0.3 : 1, false);
      blows.set(id, (blows.get(id) ?? 0) + blow);
    });
    return blows;
  }

  /** Brings a piece up to date with its body, and says how fast it moves. */
  private follow(piece: Piece, body: Body): number {
    const { x, y, z, w } = body.rigid.rotation();
    piece.was = { at: piece.at, turn: piece.turn };
    piece.at = from(body.rigid.translation());
    piece.turn = [x, y, z, w];
    const spin = body.rigid.angvel();
    return Math.hypot(...from(body.rigid.linvel())) + Math.hypot(spin.x, spin.y, spin.z) * 0.3;
  }

  private judge(piece: Piece, body: Body, blow: number): void {
    const { block } = piece;
    const velocity = from(body.rigid.linvel());
    const jolt = minus(velocity, body.velocity);
    body.velocity = velocity;
    const knock = Math.max(0, Math.hypot(jolt[0], jolt[1] + GRAVITY * TICK, jolt[2])) * body.mass;
    const footing = Math.max(0, 1 - 2 * this.rise(block.at[1]));
    const limit = toughnessOf(block) * (1 + (FOOTING - 1) * footing);

    const hardest = Math.max(blow, knock);
    if (block.kind === 'mist' && blow) this.remove(piece, 'vanished');
    else if (block.kind === 'gold' && blow >= limit) this.remove(piece, 'scored');
    else if (block.kind === 'fire' && hardest >= limit) this.explode(piece);
    else if ((block.kind === 'timber' || block.kind === 'marble') && hardest >= limit) {
      this.remove(piece, 'broke');
    }

    if (piece.fallen || !this.bodies[piece.id]) return;
    const low = piece.at[1] - Math.min(...block.size) / 2;
    const resting = Math.hypot(...velocity) < 0.6 && piece.at[1] < this.deck - 0.1;
    if (low > 0.2 && !resting) return;
    piece.fallen = true;
    slow(body.rigid, true);
    if (block.kind === 'gold') this.remove(piece, 'scored');
    else if (block.kind === 'fire') this.explode(piece);
    else this.happenings.push({ type: 'fell', id: piece.id, at: piece.at });
  }

  private explode(piece: Piece): void {
    const size = Math.cbrt(volumeOf(piece.block));
    const radius = 2.2 + size * 1.7;
    this.remove(piece, null);
    this.happenings.push({ type: 'burst', id: piece.id, at: piece.at, radius });
    this.blast(piece.at, radius, 11 + size * 6);
  }

  private remove(piece: Piece, as: 'broke' | 'vanished' | 'taken' | 'scored' | null): void {
    const body = this.bodies[piece.id];
    if (!body) return;
    this.owners.delete(body.rigid.collider(0).handle);
    this.world.removeRigidBody(body.rigid);
    this.bodies[piece.id] = null;
    piece.state = 'gone';
    if (as) this.happenings.push({ type: as, id: piece.id, at: piece.at });
  }

  private track(): void {
    this.thrown = this.thrown.filter((each) => {
      const { x, y, z, w } = each.rigid.rotation();
      each.was = { at: each.at, turn: each.turn };
      each.at = from(each.rigid.translation());
      each.turn = [x, y, z, w];
      each.age++;
      const { x: vx, y: vy, z: vz } = each.rigid.linvel();
      const spent = each.struck && Math.hypot(vx, vy, vz) < 0.8;
      if (each.age < MISSILE_LIFE && !spent && Math.hypot(...each.at) < 90) return true;
      this.world.removeRigidBody(each.rigid);
      return false;
    });
  }
}

const idle = ({ rigid }: Body) => rigid.isSleeping() || rigid.isFixed();

function slow(rigid: Rapier.RigidBody, isLying: boolean, late = 0): void {
  const drag = isLying ? LYING : DRAG;
  rigid.setLinearDamping(drag.speed + late * TIRING.speed);
  rigid.setAngularDamping(drag.spin + late * TIRING.spin);
}
