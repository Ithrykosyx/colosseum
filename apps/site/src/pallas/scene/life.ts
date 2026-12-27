import type { Color } from 'three';
import { between } from '@colosseum/core/random';
import { areaOf, boardOf, edgesAt, tileOf, type Board } from '@/pallas/engine/board';
import { cornerPlace, edgePlace, wrap } from '@/pallas/engine/hex';
import type { Game } from '@/pallas/engine/state';
import type { Crowd } from '@/pallas/scene/crowd';
import type { Troop } from '@/pallas/scene/pieces';
import { felled } from '@/pallas/scene/shapes';

/*
 * What goes on by itself while there is peace: animals graze, people leave their towns and come
 * back, and now and then a tree is felled. None of it means anything to the game.
 */

interface Spot {
  x: number;
  z: number;
}

const GRAZING = { from: 0.5, to: 0.8, across: 0.17 };
/** Out of every hundred animals. */
const HERD: readonly { kind: Troop; upTo: number; speed: number }[] = [
  { kind: 'cow', upTo: 22, speed: 0.045 },
  { kind: 'pig', upTo: 36, speed: 0.07 },
  { kind: 'sheep', upTo: 100, speed: 0.06 },
];
/** A pasture of one tile feeds three, and each further tile one more. */
const herdOf = (tiles: number) => tiles + 2;
const STROLL = 0.075;
/** How near its town somebody is on the doorstep, and going in or coming out. */
const DOORSTEP = 0.13;

interface Animal extends Spot {
  kind: Troop;
  speed: number;
  area: number;
  goal: Spot;
  yaw: number;
  wait: number;
  /** From 0 to 1 as it comes, and back as it goes. */
  here: number;
  leaving: boolean;
}
interface Citizen extends Spot {
  corner: string;
  player: number;
  /** Where they still mean to go. The last place is home. */
  way: Spot[];
  yaw: number;
  wait: number;
}

/** Seconds that each part of it takes. */
const FELLING = { chop: 1.6, fall: 1.1, lie: 5, haul: 1.2, bare: 5, grow: 14 };
const PAUSE = { from: 5, to: 13 };

export class Life {
  private animals: Animal[] = [];
  private citizens: Citizen[] = [];
  private known = 0;
  private felling: { age: number; landed: boolean } | null = null;
  private pause = 4;

  constructor(
    private readonly crowd: Crowd,
    private readonly heightAt: (x: number, z: number) => number | null,
    private readonly seat: (owner: number) => Color,
    /** Called when a tree hits the ground, at the place where its top came down. */
    private readonly onCrash: (at: Spot) => void,
  ) {}

  /** `peopleOf` tells how many live in a town. */
  sync(game: Game, peopleOf: (corner: string) => number): void {
    const { tiles, towns } = game;
    if (tiles.length < this.known) this.animals = [];
    if (tiles.length !== this.known) this.stock(boardOf(tiles));
    this.known = tiles.length;

    const before = this.citizens;
    this.citizens = Object.entries(towns).flatMap(([corner, { player }]) => {
      const { x, y } = cornerPlace(corner);
      const mine = before.filter((each) => each.corner === corner);
      return Array.from(
        { length: peopleOf(corner) },
        (_, index): Citizen =>
          mine[index] ?? { corner, player, x, z: y, way: [], yaw: 0, wait: Math.random() * 9 },
      );
    });
  }

  /** Brings each pasture as many animals as it feeds, all of which share the whole of it. */
  private stock(board: Board): void {
    for (const { id, land, areas, tiles } of board.regions) {
      if (land !== 'pasture') continue;
      const herd = this.animals.filter(
        ({ area, leaving }) => !leaving && board.region(area).id === id,
      );
      // Two that have grown together feed fewer than they did apart.
      for (const extra of herd.slice(herdOf(tiles.length))) extra.leaving = true;
      for (let index = herd.length; index < herdOf(tiles.length); index++) {
        const area = areas[areas.length - 1 - ((index * 2) % areas.length)] ?? id;
        const drawn = Math.random() * 100;
        const { kind, speed } = HERD.find(({ upTo }) => drawn < upTo) ?? {
          kind: 'sheep',
          speed: 0.06,
        };
        const at = grazing(board, area, Math.random);
        const [yaw, wait] = [Math.random() * 6.3, Math.random() * 8];
        this.animals.push({
          kind,
          speed,
          area,
          ...at,
          goal: at,
          yaw,
          wait,
          here: 0,
          leaving: false,
        });
      }
    }
  }

  /** `isDown` tells whether a tile has come to rest. Without time, everything keeps its place. */
  update(delta: number, time: number, game: Game, isDown: (tile: number) => boolean): void {
    const board = boardOf(game.tiles);
    this.animals = this.animals.filter(({ here, leaving }) => !leaving || (here > 0 && delta > 0));
    this.animals.forEach((each, index) => {
      if (delta > 0) this.graze(each, board, delta);
      if (!isDown(tileOf(each.area))) return;
      const change = delta > 0 ? delta * 2 : 1;
      each.here = Math.min(Math.max(each.here + (each.leaving ? -change : change), 0), 1);
      const isWalking = each.wait <= 0;
      this.crowd.draw(each.kind, {
        ...this.onGround(each, isWalking ? Math.abs(Math.sin(time * 9 + index)) * 0.008 : 0),
        yaw: each.yaw,
        size: each.here,
        // Now and then it lowers its head to the grass.
        pitch: isWalking ? 0 : Math.max(0, Math.sin(time * 0.9 + index * 2)) * 0.22,
      });
    });
    if (delta === 0) return;
    this.citizens.forEach((each, index) => {
      this.stroll(each, game, delta);
      const home = cornerPlace(each.corner);
      const far = Math.hypot(each.x - home.x, each.z - home.y);
      if (each.way.length === 0) return;
      this.crowd.draw(
        'citizen',
        {
          ...this.onGround(each, each.wait > 0 ? 0 : Math.abs(Math.sin(time * 11 + index)) * 0.01),
          yaw: each.yaw,
          size: Math.min(1, far / DOORSTEP),
        },
        this.seat(each.player),
      );
    });
  }

  private onGround({ x, z }: Spot, up: number) {
    return { x, y: (this.heightAt(x, z) ?? 0) + up, z };
  }

  private graze(each: Animal, board: Board, delta: number): void {
    if (each.wait > 0) {
      each.wait -= delta;
      if (each.wait > 0) return;
      each.area = nextPasture(board, each.area);
      each.goal = grazing(board, each.area, Math.random);
    }
    if (walk(each, each.goal, each.speed * delta)) each.wait = between(Math.random, 3, 11);
  }

  private stroll(each: Citizen, game: Game, delta: number): void {
    if (each.wait > 0) {
      each.wait -= delta;
      return;
    }
    const [goal] = each.way;
    if (!goal) {
      each.way = this.outing(each, game);
      return;
    }
    if (!walk(each, goal, STROLL * delta)) return;
    each.way.shift();
    each.wait = each.way.length > 0 ? between(Math.random, 0.6, 3.5) : between(Math.random, 4, 18);
  }

  /** A few places around the town, or some way down a road, and home again. */
  private outing({ corner, player }: Citizen, game: Game): Spot[] {
    const { x, y } = cornerPlace(corner);
    const home = { x, z: y };
    const roads = edgesAt(corner).filter((edge) => game.roads[edge] === player);
    const road = roads[Math.floor(Math.random() * roads.length)];
    if (road && Math.random() < 0.5) {
      const middle = edgePlace(road);
      const far = between(Math.random, 0.7, 1.7);
      return [{ x: x + (middle.x - x) * far, z: y + (middle.y - y) * far }, home];
    }
    const stops = Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => {
      const [angle, far] = [Math.random() * 6.3, between(Math.random, 0.2, 0.36)];
      return { x: x + Math.cos(angle) * far, z: y + Math.sin(angle) * far };
    });
    const dry = stops.filter((stop) => this.heightAt(stop.x, stop.z) !== null);
    return dry.length > 0 ? [...dry, home] : [];
  }

  /** Fells one of these trees, clears it away and lets another grow in its place. */
  fell(trees: readonly Spot[], delta: number): void {
    const { tree, toward } = felled;
    if (!this.felling) {
      this.pause -= delta;
      const chosen = trees[Math.floor(Math.random() * trees.length)];
      if (this.pause > 0 || !chosen) return;
      const angle = Math.random() * Math.PI * 2;
      tree.value.set(chosen.x, chosen.z, 0, 1);
      toward.value.set(Math.cos(angle), Math.sin(angle));
      this.felling = { age: 0, landed: false };
    }
    this.felling.age += delta;
    let { age } = this.felling;
    const { chop, fall, lie, haul, bare, grow } = FELLING;
    const lean = Math.PI / 2 - 0.08;
    if (age < chop) {
      // It shudders at each blow of the axe.
      tree.value.z = Math.exp(-((age * 2.5) % 1) * 6) * 0.05;
      return;
    }
    age -= chop;
    if (age < fall) {
      tree.value.z = (age / fall) ** 2.6 * lean;
      return;
    }
    tree.value.z = lean;
    if (!this.felling.landed) {
      this.felling.landed = true;
      const { x, y } = tree.value;
      this.onCrash({ x: x + toward.value.x * 0.25, z: y + toward.value.y * 0.25 });
    }
    age -= fall + lie;
    if (age < 0) return;
    tree.value.w = Math.max(1 - age / haul, 0);
    age -= haul + bare;
    if (age < 0) return;
    tree.value.z = 0;
    tree.value.w = Math.min(age / grow, 1);
    if (age < grow) return;
    this.felling = null;
    this.pause = between(Math.random, PAUSE.from, PAUSE.to);
  }
}

/** Takes a step toward a place, and tells whether that was the last. */
function walk(each: Spot & { yaw: number }, goal: Spot, step: number): boolean {
  const [dx, dz] = [goal.x - each.x, goal.z - each.z];
  const far = Math.hypot(dx, dz);
  if (far <= step) return true;
  each.x += (dx / far) * step;
  each.z += (dz / far) * step;
  const off = Math.atan2(dx, dz) - each.yaw;
  each.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(step * 50, 1);
  return false;
}

/** Somewhere on a side of a tile, clear of its number and of the towns at its corners. */
function grazing(board: Board, area: number, random: () => number): Spot {
  const tile = board.tiles[tileOf(area)] ?? { q: 0, r: 0 };
  const angle = ((area % 6) * Math.PI) / 3;
  const out = between(random, GRAZING.from, GRAZING.to);
  const across = between(random, -GRAZING.across, GRAZING.across);
  return {
    x: Math.sqrt(3) * (tile.q + tile.r / 2) + Math.cos(angle) * out - Math.sin(angle) * across,
    z: 1.5 * tile.r + Math.sin(angle) * out + Math.cos(angle) * across,
  };
}

/** Where it already is, or the pasture next to that, on whichever tile. */
function nextPasture(board: Board, area: number): number {
  if (Math.random() < 0.35) return area;
  const tile = tileOf(area);
  const beside = [
    areaOf(tile, wrap(area + 1)),
    areaOf(tile, wrap(area - 1)),
    board.across(area),
  ].filter((each) => each !== null && board.region(each).id === board.region(area).id);
  return beside[Math.floor(Math.random() * beside.length)] ?? area;
}
