import { Box3, DoubleSide, Group, Line3, Mesh, Ray, Vector3, type Material } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { between, type Random } from '@colosseum/core/random';
import {
  AREA,
  areaAt,
  areaKey,
  buildArea,
  gateKey,
  neighbour,
  rollGate,
  rollLayout,
  SIDES,
  tunnelsOf,
  type Gate,
  type Layout,
  type Room,
  type Spot,
  type Tunnel,
} from '@/erebus/game/cave';
import type { ItemId } from '@/erebus/game/items';
import { Paths, type Walkable } from '@/erebus/game/paths';
import { depthOf, rollTerrain, STANDING, TARTARUS, type Terrain } from '@/erebus/game/terrain';
import type { Hit } from '@/erebus/game/sensing';

/** Areas kept in each direction around the one the player is in. */
const REACH = 2;
/** Areas this close never change, so nothing shifts where the player could touch it. */
const STABLE = 1;
/** Seconds spent in one area before others change. */
const PATIENCE = [8, 45] as const;
/** How much of what may change does, from a single wall to nearly everything. */
const CHANGE_CHANCE = [0.15, 0.95] as const;
const ITEM_CHANCE = 0.25;
/** Surfaces steeper than this are walls; anything flatter can be stood on. */
const FLOOR_NORMAL_Y = 0.7;
/** How squarely a foot must meet a floor. Lower is the edge of a step too high to climb. */
const FOOTING = 0.4;
const SURFACES_PER_AREA = 128;
/** How far a wanderer looks ahead, in metres of walking. */
const ROAM = 34;
/** Metres of height a way must gain for each metre walked, or it is only a long way round. */
const DETOUR = 0.1;
/** Close enough to a goal to be shown the next one. */
const REACHED = 2.5;

/** An upright capsule; `position` is its centre. */
export interface Capsule {
  radius: number;
  /** Total, including both caps. */
  height: number;
}

interface Built extends Walkable {
  mesh: Mesh;
  bvh: MeshBVH;
  surfaceOfVertex: Uint8Array;
  plinth: Vector3 | null;
  /** Unlike an area's place in the grid, never used twice. */
  serial: number;
}
interface Area {
  i: number;
  j: number;
  layout: Layout;
  built: Built | null;
}
/** A change being prepared, applied all at once so that no border is ever left open. */
interface Shift {
  areas: Map<string, Area>;
  gates: Map<string, Gate>;
}

/** What the presence needs to know of the world. */
export interface Territory {
  resolve: (position: Vector3, capsule: Capsule) => boolean;
  overlaps: (position: Vector3, capsule: Capsule) => boolean;
  /** Ways to walk on from here, each ending in the middle of a room. */
  routes: (from: Vector3) => Vector3[][];
  /** The way to one place, or nothing if there is none. */
  way: (from: Vector3, to: Vector3) => Vector3[];
  /** The middle of every room. */
  havens: () => Vector3[];
}

/** An endless cave, of which only the areas around the player exist. */
export class World implements Territory {
  readonly group = new Group();
  readonly spawn: Vector3;
  private areas = new Map<string, Area>();
  private gates = new Map<string, Gate>();
  private centre: [number, number] = [0, 0];
  private patience: number;
  private pending: Shift | null = null;
  private serial = 0;
  private readonly terrain: Terrain;
  /** Worked out again only after something has changed. */
  private paths: Paths | null = null;
  /** Where the way deeper or higher has led so far, the newest last. */
  private goals: Vector3[] = [];
  private goalDeeper = true;

  constructor(
    private readonly random: Random,
    private readonly material: Material,
    /** What the player has yet to find, the most needed first. */
    private readonly wanted: () => readonly ItemId[] = () => [],
  ) {
    this.terrain = rollTerrain(random);
    this.patience = between(random, ...PATIENCE);
    this.recentre();
    this.spawn = this.standing(this.area(0, 0)?.layout.rooms[0] ?? { x: 0, z: 0 });
  }

  /** Follows the player. Returns the keys of areas that are no longer what they were. */
  update(delta: number, player: Vector3): string[] {
    const [i, j] = areaAt(player);
    if (i !== this.centre[0] || j !== this.centre[1]) {
      this.centre = [i, j];
      return this.recentre();
    }
    this.patience -= delta;
    if (this.patience <= 0 && !this.pending) this.prepareShift();
    return this.buildNext();
  }

  /** Whether there is a floor here to stand on. */
  holds(position: Vector3): boolean {
    return Boolean(this.area(...areaAt(position))?.built);
  }

  /** Where each item stands. */
  items(): { id: ItemId; at: Vector3 }[] {
    return [...this.areas.values()].flatMap(({ layout, built }) =>
      layout.item && built?.plinth ? [{ id: layout.item, at: built.plinth }] : [],
    );
  }

  take(id: ItemId): void {
    for (const { layout } of this.areas.values()) if (layout.item === id) layout.item = null;
  }

  /** Makes the far areas change at once, instead of when they would have. */
  stir(): void {
    this.abandonShift();
    this.prepareShift(1);
  }

  /** For the map: every room and tunnel, and whether they may still change. */
  chart(): { key: string; settled: boolean; rooms: Room[]; tunnels: Tunnel[] }[] {
    return [...this.areas].map(([key, { i, j, layout }]) => ({
      key,
      settled: this.distance(i, j) <= STABLE,
      rooms: layout.rooms,
      tunnels: tunnelsOf(i, j, layout, this.gates),
    }));
  }

  routes(from: Vector3): Vector3[][] {
    return this.findPaths()
      .routes(from, ROAM)
      .map((route) => route.map((spot) => this.standing(spot)));
  }

  way(from: Vector3, to: Vector3): Vector3[] {
    return this.findPaths()
      .way(from, to)
      .map((spot) => this.standing(spot));
  }

  /**
   * The way that leads deeper or higher, as far as the caves exist. It keeps to one goal until that
   * is reached or gone, and does not lead back to the last few, or it could turn around for ever.
   */
  wayToward(from: Vector3, deeper: boolean): Vector3[] {
    const goal = this.goals.at(-1);
    if (goal && this.goalDeeper === deeper && goal.distanceTo(from) > REACHED) {
      const way = this.havens().some((haven) => haven.equals(goal)) ? this.way(from, goal) : [];
      if (way.length > 0) return way;
    }
    if (this.goalDeeper !== deeper) this.goals = [];
    this.goalDeeper = deeper;

    const sign = deeper ? -1 : 1;
    const { height, climb } = this.terrain;
    const way = this.findPaths()
      .best(from, ({ x, z }, walked) => {
        const gain = (height(x, z) + climb(x, z)) * sign - walked * DETOUR;
        const known = [from, ...this.goals].some((past) => Math.hypot(x - past.x, z - past.z) < 6);
        return known ? gain - 1000 : gain;
      })
      .map((spot) => this.standing(spot));
    const end = way.at(-1);
    if (end) this.goals = [...this.goals.slice(-8), end.clone()];
    return way;
  }

  havens(): Vector3[] {
    return [...this.areas.values()].flatMap(({ built }) =>
      (built?.rooms ?? []).map((room) => this.standing(room)),
    );
  }

  /** Steps from area to area along the ray, and stops at the first that it strikes. */
  cast(origin: Vector3, direction: Vector3, range: number): Hit | null {
    const ray = new Ray(origin, direction);
    let [i, j] = areaAt(origin);
    const stepX = Math.sign(direction.x);
    const stepZ = Math.sign(direction.z);
    const until = (index: number, step: number, from: number, along: number) =>
      step === 0 ? Infinity : ((index + step / 2) * AREA - from) / along;
    for (let entered = 0; entered <= range;) {
      const built = this.area(i, j)?.built;
      const found = built?.bvh.raycastFirst(ray, DoubleSide, 0, range);
      if (built && found?.face) {
        const normal = found.face.normal.clone();
        if (normal.dot(direction) > 0) normal.negate();
        const surface = built.surfaceOfVertex[found.face.a] ?? 0;
        return {
          point: found.point,
          normal,
          distance: found.distance,
          surface: built.serial * SURFACES_PER_AREA + surface,
        };
      }
      const nextX = until(i, stepX, origin.x, direction.x);
      const nextZ = until(j, stepZ, origin.z, direction.z);
      entered = Math.min(nextX, nextZ);
      if (nextX <= nextZ) i += stepX;
      else j += stepZ;
    }
    return null;
  }

  /** Pushes a capsule out of whatever it overlaps. Returns whether it is standing on something. */
  resolve(position: Vector3, capsule: Capsule): boolean {
    const spine = this.spine(position, capsule);
    const bounds = this.bounds(spine, capsule);
    const onSurface = new Vector3();
    const onSpine = new Vector3();
    const slope = new Vector3();
    let grounded = false;
    for (const bvh of this.nearby(bounds)) {
      bvh.shapecast({
        intersectsBounds: (box) => box.intersectsBox(bounds),
        intersectsTriangle: (triangle) => {
          const distance = triangle.closestPointToSegment(spine, onSurface, onSpine);
          if (distance >= capsule.radius) return false;
          const push = onSpine.sub(onSurface);
          triangle.getNormal(slope);
          // By the surface, not the contact: a foot sunk into a gentle rise meets it at an angle.
          if (Math.abs(slope.y) > FLOOR_NORMAL_Y && push.y > distance * FOOTING) {
            // Straight up, or standing still on a slope would slide.
            grounded = true;
            const across = push.x ** 2 + push.z ** 2;
            push.set(0, Math.sqrt(capsule.radius ** 2 - across) - push.y, 0);
          } else {
            push.setLength(capsule.radius - distance);
          }
          spine.start.add(push);
          spine.end.add(push);
          return false;
        },
      });
    }
    spine.getCenter(position);
    return grounded;
  }

  overlaps(position: Vector3, capsule: Capsule): boolean {
    const spine = this.spine(position, capsule);
    const bounds = this.bounds(spine, capsule);
    return this.nearby(bounds).some((bvh) =>
      bvh.shapecast({
        intersectsBounds: (box) => box.intersectsBox(bounds),
        intersectsTriangle: (triangle) => triangle.closestPointToSegment(spine) < capsule.radius,
      }),
    );
  }

  dispose(): void {
    this.abandonShift();
    for (const area of this.areas.values()) this.demolish(area);
    this.areas.clear();
  }

  private standing({ x, z }: Spot): Vector3 {
    return new Vector3(x, this.terrain.height(x, z) + STANDING, z);
  }

  private findPaths(): Paths {
    this.paths ??= new Paths(
      [...this.areas.values()].map(({ built }) => built).filter((built) => built !== null),
    );
    return this.paths;
  }

  /** What an area holds depends on how deep it lies. */
  private roll(i: number, j: number, item: ItemId | null): Layout {
    const depth = depthOf(this.standing({ x: i * AREA, z: j * AREA }).y);
    const sunk = Math.min(Math.max(depth / TARTARUS, 0), 1);
    return rollLayout(i, j, item, sunk, this.random);
  }

  private area(i: number, j: number): Area | undefined {
    return this.areas.get(areaKey(i, j));
  }

  private distance(i: number, j: number): number {
    return Math.max(Math.abs(i - this.centre[0]), Math.abs(j - this.centre[1]));
  }

  /** Forgets what is now too far away, and lays out what has come within reach. */
  private recentre(): string[] {
    this.abandonShift();
    this.patience = between(this.random, ...PATIENCE);
    const lost: string[] = [];
    for (const [key, area] of this.areas) {
      if (this.distance(area.i, area.j) <= REACH) continue;
      this.demolish(area);
      this.areas.delete(key);
      lost.push(key);
    }

    const places: [number, number][] = [];
    for (let i = -REACH; i <= REACH; i++) {
      for (let j = -REACH; j <= REACH; j++) places.push([this.centre[0] + i, this.centre[1] + j]);
    }
    places.sort((a, b) => this.distance(...a) - this.distance(...b));
    const borders = new Set<string>();
    for (const [i, j] of places) {
      for (const side of SIDES) {
        const key = gateKey(i, j, side);
        borders.add(key);
        if (!this.gates.has(key)) this.gates.set(key, rollGate(key, this.gates, this.random));
      }
      if (this.area(i, j)) continue;
      const item = this.areas.size === 0 ? null : this.rollItem([...this.areas.values()]);
      this.areas.set(areaKey(i, j), { i, j, layout: this.roll(i, j, item), built: null });
    }
    for (const key of this.gates.keys()) if (!borders.has(key)) this.gates.delete(key);

    for (const area of this.areas.values()) {
      if (!area.built && this.distance(area.i, area.j) <= STABLE) this.show(area, this.gates);
    }
    return lost;
  }

  /** Something is always out there to be found, until everything has been. */
  private rollItem(areas: readonly Area[]): ItemId | null {
    const placed = areas.map(({ layout }) => layout.item);
    const left = this.wanted().filter((id) => !placed.includes(id));
    const none = placed.every((id) => id === null);
    if (!none && this.random() >= ITEM_CHANCE) return null;
    return left[none ? 0 : Math.floor(this.random() * left.length)] ?? null;
  }

  private prepareShift(chance = between(this.random, ...CHANGE_CHANCE)): void {
    this.patience = between(this.random, ...PATIENCE);
    const loose = [...this.areas].filter(([, { i, j }]) => this.distance(i, j) > STABLE);
    const chosen = new Set(loose.filter(() => this.random() < chance).map(([key]) => key));
    if (chosen.size === 0) return;

    const gates = new Map(this.gates);
    const rerolled = new Set<string>();
    for (const [key, { i, j }] of loose) {
      if (!chosen.has(key)) continue;
      for (const side of SIDES) {
        if (this.distance(...neighbour(i, j, side)) > STABLE) rerolled.add(gateKey(i, j, side));
      }
    }
    for (const key of rerolled) gates.delete(key);
    for (const key of rerolled) gates.set(key, rollGate(key, gates, this.random));

    const kept = [...this.areas].filter(([key]) => !chosen.has(key)).map(([, area]) => area);
    const areas = new Map<string, Area>();
    for (const [key, { i, j, layout }] of loose) {
      const affected = SIDES.some((side) => rerolled.has(gateKey(i, j, side)));
      if (!chosen.has(key) && !affected) continue;
      const next = chosen.has(key)
        ? this.roll(i, j, this.rollItem([...kept, ...areas.values()]))
        : layout;
      areas.set(key, { i, j, layout: next, built: null });
    }
    this.pending = { areas, gates };
  }

  /** One area a frame, which is quick enough not to be noticed. */
  private buildNext(): string[] {
    const missing = [...this.areas.values()].find(({ built }) => !built);
    if (missing) {
      this.show(missing, this.gates);
      return [];
    }
    if (!this.pending) return [];
    const { areas, gates } = this.pending;
    const next = [...areas.values()].find(({ built }) => !built);
    if (next) {
      next.built = this.build(next, gates);
      return [];
    }

    this.pending = null;
    this.gates = gates;
    for (const [key, area] of areas) {
      const before = this.areas.get(key);
      if (before) this.demolish(before);
      this.areas.set(key, area);
      if (area.built) this.group.add(area.built.mesh);
    }
    this.paths = null;
    return [...areas.keys()];
  }

  private abandonShift(): void {
    for (const area of this.pending?.areas.values() ?? []) this.demolish(area);
    this.pending = null;
  }

  private build({ i, j, layout }: Area, gates: Map<string, Gate>): Built {
    const { geometry, plinth, ...rest } = buildArea(i, j, layout, gates, this.terrain);
    return {
      ...rest,
      mesh: new Mesh(geometry, this.material),
      bvh: new MeshBVH(geometry),
      plinth: plinth && new Vector3(plinth.x, plinth.y, plinth.z),
      serial: ++this.serial,
    };
  }

  private show(area: Area, gates: Map<string, Gate>): void {
    area.built = this.build(area, gates);
    this.paths = null;
    this.group.add(area.built.mesh);
  }

  private demolish({ built }: Area): void {
    if (!built) return;
    this.paths = null;
    this.group.remove(built.mesh);
    built.mesh.geometry.dispose();
  }

  private nearby(bounds: Box3): MeshBVH[] {
    const [fromI, fromJ] = areaAt(bounds.min);
    const [toI, toJ] = areaAt(bounds.max);
    const found: MeshBVH[] = [];
    for (let i = fromI; i <= toI; i++) {
      for (let j = fromJ; j <= toJ; j++) {
        const built = this.area(i, j)?.built;
        if (built) found.push(built.bvh);
      }
    }
    return found;
  }

  private spine(position: Vector3, { height, radius }: Capsule): Line3 {
    const reach = new Vector3(0, height / 2 - radius, 0);
    return new Line3(position.clone().sub(reach), position.clone().add(reach));
  }

  private bounds(spine: Line3, { radius }: Capsule): Box3 {
    return new Box3().setFromPoints([spine.start, spine.end]).expandByScalar(radius);
  }
}
