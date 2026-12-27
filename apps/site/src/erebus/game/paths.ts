import type { Disc, Room, Spot, Tunnel } from '@/erebus/game/cave';

/** What can be walked in one area. */
export interface Walkable {
  rooms: readonly Room[];
  tunnels: readonly Tunnel[];
  /** Whatever stands in the way. */
  obstacles: readonly Disc[];
}

interface Node extends Spot {
  /** Whether it is the middle of a room, where a walk may end. */
  room: boolean;
  next: Map<Node, number>;
}
/** Where a place meets the middle line of a tunnel, which nothing ever stands on. */
interface Join {
  tunnel: Tunnel;
  at: Spot;
  /** How far away that is. */
  walked: number;
}
/** One step of a walk: how far it is by now, and where it came from. */
interface Step {
  walked: number;
  before: Node | null;
  /** Where the first tunnel is joined. */
  start: Spot;
}

const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
/** How much space a straight line needs on both sides. The walls are rough, so they need more. */
const CLEARANCE = 0.7;
const ROUGH = 0.3;
/** This near to either end a line may be as tight as the end itself. */
const LEEWAY = 1;
const SAMPLE = 0.4;
const SIGHT = 10;
/** Metres between the places where a tunnel may be joined. */
const JOIN_EVERY = 1.5;

/** The spot on a tunnel's middle line nearest to a place, and how far along it that is. */
export function alongTunnel(spot: Spot, { from, to }: Tunnel): { at: Spot; along: number } {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const t = ((spot.x - from.x) * dx + (spot.z - from.z) * dz) / (dx * dx + dz * dz || 1);
  const along = Math.min(Math.max(t, 0), 1);
  return { at: { x: from.x + dx * along, z: from.z + dz * along }, along };
}

/** Finds ways through the caves, by the middle of every tunnel and room. */
export class Paths {
  private readonly nodes = new Map<string, Node>();
  private readonly rooms: Room[];
  private readonly tunnels: Tunnel[];
  private readonly obstacles: Disc[];

  constructor(areas: readonly Walkable[]) {
    this.rooms = areas.flatMap(({ rooms }) => rooms);
    this.tunnels = areas.flatMap(({ tunnels }) => tunnels);
    this.obstacles = areas.flatMap(({ obstacles }) => obstacles);
    for (const room of this.rooms) this.node(room).room = true;
    for (const { from, to } of this.tunnels) {
      const [a, b] = [this.node(from), this.node(to)];
      a.next.set(b, apart(a, b));
      b.next.set(a, apart(a, b));
    }
  }

  /** The way to the middle of every room that can be reached within `range` metres of walking. */
  routes(from: Spot, range: number): Spot[][] {
    const found = this.explore(this.joins(from));
    return [...found]
      .filter(([node, { walked }]) => node.room && walked <= range)
      .map(([node]) => this.trace(found, node));
  }

  /** The way to one place, or nothing if there is none. */
  way(from: Spot, to: Spot): Spot[] {
    if (apart(from, to) <= SIGHT && this.sight(from)(to)) return [to];
    const here = this.joins(from);
    const there = this.joins(to);
    const found = this.explore(here);
    let best: Spot[] = [];
    let length = Infinity;
    const offer = (total: number, way: () => Spot[]) => {
      if (total >= length) return;
      length = total;
      best = way();
    };
    for (const { tunnel, at, walked } of there) {
      for (const join of here) {
        if (join.tunnel !== tunnel) continue;
        offer(join.walked + apart(join.at, at) + walked, () => [join.at, at, to]);
      }
      for (const exit of [this.node(tunnel.from), this.node(tunnel.to)]) {
        offer((found.get(exit)?.walked ?? Infinity) + apart(exit, at) + walked, () => [
          ...this.trace(found, exit),
          at,
          to,
        ]);
      }
    }
    return best;
  }

  /** The way to whichever room is worth the most, given how far a walk it is. */
  best(from: Spot, worth: (room: Spot, walked: number) => number): Spot[] {
    const found = this.explore(this.joins(from));
    let best: Node | null = null;
    let most = -Infinity;
    for (const [node, { walked }] of found) {
      if (!node.room || worth(node, walked) <= most) continue;
      best = node;
      most = worth(node, walked);
    }
    return best ? this.trace(found, best) : [];
  }

  private node({ x, z }: Spot): Node {
    const key = `${x.toFixed(2)},${z.toFixed(2)}`;
    const node = this.nodes.get(key) ?? { x, z, room: false, next: new Map<Node, number>() };
    this.nodes.set(key, node);
    return node;
  }

  /** Everywhere a tunnel can be walked to in a straight line, or else the nearest one. */
  private joins(spot: Spot): Join[] {
    const canSee = this.sight(spot);
    const joins = this.tunnels.flatMap((tunnel) => {
      const { from, to } = tunnel;
      const pieces = Math.ceil(apart(from, to) / JOIN_EVERY) || 1;
      const along = Array.from({ length: pieces + 1 }, (_, piece) => ({
        x: from.x + ((to.x - from.x) * piece) / pieces,
        z: from.z + ((to.z - from.z) * piece) / pieces,
      }));
      return [alongTunnel(spot, tunnel).at, ...along].map((at) => ({
        tunnel,
        at,
        walked: apart(spot, at),
      }));
    });
    const clear = joins.filter(({ at, walked }) => walked <= SIGHT && canSee(at));
    return clear.length > 0 ? clear : joins.sort((a, b) => a.walked - b.walked).slice(0, 1);
  }

  /** The shortest walk from here to everywhere. */
  private explore(joins: readonly Join[]): Map<Node, Step> {
    const found = new Map<Node, Step>();
    const open = new Map<Node, Step>();
    for (const { tunnel, at, walked: away } of joins) {
      for (const exit of [this.node(tunnel.from), this.node(tunnel.to)]) {
        const walked = away + apart(at, exit);
        if (walked >= (open.get(exit)?.walked ?? Infinity)) continue;
        open.set(exit, { walked, before: null, start: at });
      }
    }
    while (open.size > 0) {
      const [node, step] = [...open].reduce((a, b) => (b[1].walked < a[1].walked ? b : a));
      open.delete(node);
      found.set(node, step);
      for (const [next, length] of node.next) {
        const walked = step.walked + length;
        if (found.has(next) || walked >= (open.get(next)?.walked ?? Infinity)) continue;
        open.set(next, { walked, before: node, start: step.start });
      }
    }
    return found;
  }

  private trace(found: ReadonlyMap<Node, Step>, end: Node): Spot[] {
    const route: Spot[] = [];
    for (let node: Node | null = end; node; node = found.get(node)?.before ?? null) {
      route.unshift({ x: node.x, z: node.z });
    }
    const start = found.get(end)?.start;
    return start ? [start, ...route] : route;
  }

  /** Tells whether a place no further than `SIGHT` can be walked to from here in a straight line. */
  private sight(from: Spot): (to: Spot) => boolean {
    const isNear = (disc: Disc) => apart(from, disc) < SIGHT + disc.radius;
    const hollows = this.rooms.flatMap((room) => [room, ...room.lobes]).filter(isNear);
    const tunnels = this.tunnels.filter(
      (tunnel) => apart(from, alongTunnel(from, tunnel).at) < SIGHT + tunnel.width,
    );
    const obstacles = this.obstacles.filter(isNear);
    const inside = (spot: Spot) => (disc: Disc) => disc.radius - apart(spot, disc);
    const space = (spot: Spot) =>
      Math.min(
        Math.max(
          ...hollows.map(inside(spot)),
          ...tunnels.map((tunnel) => tunnel.width - apart(spot, alongTunnel(spot, tunnel).at)),
        ) - ROUGH,
        ...obstacles.map((disc) => -inside(spot)(disc)),
      );

    const here = Math.min(space(from), CLEARANCE);
    return (to) => {
      const length = apart(from, to);
      const there = Math.min(space(to), CLEARANCE);
      const steps = Math.ceil(length / SAMPLE);
      for (let step = 1; step < steps; step++) {
        const t = step / steps;
        const spot = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
        const needed = Math.min(
          CLEARANCE,
          t * length < LEEWAY ? here : Infinity,
          (1 - t) * length < LEEWAY ? there : Infinity,
        );
        if (space(spot) < needed) return false;
      }
      return true;
    };
  }
}
