import { Vector3, type Color } from 'three';
import type { Land } from '@/pallas/engine/tiles';
import { alongWay, type Way } from '@/pallas/scene/channels';
import type { Crowd, Pose, Sparks } from '@/pallas/scene/crowd';

/*
 * Soldiers on the land, and how they fight. The rules have already decided everything: a battle is
 * only shown, and whoever was lost stands until the moment they are struck.
 */

/** How a zone attacks: each land in its own way, and across the sea by ship. */
export type Style = Land | 'sea';

export interface Camp {
  region: number;
  /** Null for the Grey. */
  owner: number | null;
  fit: number;
  hurt: number;
  /** The middle of the zone. */
  heart: { x: number; z: number };
  /** How large the yard is that it must fit in, or null where it stands in the open. */
  yard: number | null;
}
type Base = Pick<Camp, 'heart' | 'yard'>;
export interface Battle {
  from: number;
  to: number;
  style: Style;
  /** How many blows it stands for. */
  blows: number;
  /** The way that ships take out to sea, and the one they come in by. */
  course?: readonly [Way, Way];
}

interface Soldier {
  x: number;
  z: number;
  yaw: number;
  /** Where to stand when there is nothing else to do. */
  post: { x: number; z: number };
  hurt: boolean;
  /** From 0 to 1 as it lies down. */
  down: number;
  /** From 0 to 1 as it comes, and back as it goes. */
  here: number;
  leaving: boolean;
  phase: number;
}
interface Garrison {
  camp: Camp;
  soldiers: Soldier[];
  /** Where it was taken from, until someone has moved in from there. */
  source: Base | null;
}
interface Fight extends Battle {
  age: number;
  length: number;
  /** When the blows land. */
  hits: number[];
  landed: number;
  color: Color;
  start: Vector3;
  goal: Vector3;
}

const WALK = 1.5;
const MOST_SHOWN = 11;
/** Battles shown at once. When computers play fast there would be far more. */
const MOST_FIGHTS = 5;
const LEAD: Record<Style, number> = {
  forest: 0.75,
  quarry: 0.85,
  pasture: 0.7,
  farm: 0.6,
  sea: 1.8,
};
/** How far from the coast ships set out and land. */
const SHORE = 0.1;
const BETWEEN_BLOWS = 0.42;
const ENDING = 0.6;

/** Few are shown one for one, and many as a crowd. */
const shownOf = (count: number) =>
  Math.min(count <= 5 ? count : 5 + Math.ceil((count - 5) / 4), MOST_SHOWN);
const smooth = (t: number) => {
  const k = Math.min(Math.max(t, 0), 1);
  return k * k * (3 - 2 * k);
};

/** Ranks in front of the standard, the first in the middle. Within walls they stand closer. */
function postAt(index: number, count: number, { heart: { x, z }, yard }: Base) {
  const wide = count > 8 ? 4 : 3;
  const row = Math.floor(index / wide);
  const inRow = Math.min(wide, count - row * wide);
  const column = (index % wide) - (inRow - 1) / 2;
  return yard === null
    ? { x: x + column * 0.17, z: z + 0.14 + row * 0.15 }
    : { x: x + column * 0.12 * yard, z: z + (row * 0.11 - 0.02) * yard };
}

export class Armies {
  private garrisons = new Map<number, Garrison>();
  private fights: Fight[] = [];
  private waiting = new Map<number, Camp>();

  constructor(
    private readonly crowd: Crowd,
    private readonly sparks: Sparks,
    private readonly colorOf: (owner: number | null) => Color,
    private readonly heightAt: (x: number, z: number) => number | null,
    private readonly seaLevel: () => number,
    private readonly jolt: (strength: number) => void,
  ) {}

  /** Takes in how things stand, at once or when the battle for it is over. */
  sync(camps: readonly Camp[], battles: readonly Battle[], still: boolean): void {
    if (!still) for (const battle of battles) this.begin(battle);
    const busy = new Set(this.fights.flatMap(({ from, to }) => [from, to]));
    for (const camp of camps) {
      if (busy.has(camp.region)) this.waiting.set(camp.region, camp);
      else this.settle(camp, still);
    }
    const present = new Set(camps.map(({ region }) => region));
    for (const region of this.garrisons.keys()) {
      if (!present.has(region)) this.garrisons.delete(region);
    }
  }

  /** Takes the soldiers away, for them to fall in again. */
  muster(): void {
    for (const { soldiers } of this.garrisons.values()) for (const each of soldiers) each.here = 0;
  }

  private begin(battle: Battle): void {
    const [from, to] = [this.garrisons.get(battle.from), this.garrisons.get(battle.to)];
    if (!from || !to || this.fights.length >= MOST_FIGHTS) return;
    const lead = LEAD[battle.style];
    const blows = Math.min(battle.blows, 4);
    const hits = Array.from({ length: blows }, (_, blow) => lead + blow * BETWEEN_BLOWS);
    this.fights.push({
      ...battle,
      age: 0,
      hits,
      landed: 0,
      length: (hits.at(-1) ?? lead) + ENDING,
      color: this.colorOf(from.camp.owner),
      start: this.on(from.camp.heart),
      goal: this.on(to.camp.heart),
    });
  }

  private on({ x, z }: { x: number; z: number }): Vector3 {
    return new Vector3(x, this.heightAt(x, z) ?? 0, z);
  }

  /** Lets soldiers come and go until as many are shown as there should be. */
  private settle(camp: Camp, still: boolean): void {
    const old = this.garrisons.get(camp.region);
    const isTaken = old !== undefined && old.camp.owner !== camp.owner;
    const soldiers = old?.soldiers ?? [];
    if (isTaken) for (const each of soldiers) each.leaving = true;
    const staying = soldiers.filter(({ leaving }) => !leaving);
    const count = shownOf(camp.fit + camp.hurt);
    const hurt =
      camp.hurt === 0 ? 0 : Math.max(1, Math.round((camp.hurt / (camp.fit + camp.hurt)) * count));
    for (const extra of staying.splice(count)) extra.leaving = true;
    // Whoever takes a zone walks in from the one they came from.
    const from = isTaken ? this.cameFrom(camp) : (old?.source ?? null);
    for (let index = staying.length; index < count; index++) {
      const post = postAt(index, count, camp);
      const start = from ? postAt(index, count, from) : post;
      const soldier: Soldier = {
        ...start,
        yaw: 0,
        post,
        hurt: false,
        down: 0,
        here: still || from ? 1 : 0,
        leaving: false,
        phase: Math.random() * 6,
      };
      staying.push(soldier);
      soldiers.push(soldier);
    }
    staying.forEach((each, index) => {
      each.post = postAt(index, count, camp);
      each.hurt = index >= count - hurt;
      if (still) Object.assign(each, each.post, { down: Number(each.hurt), here: 1 });
    });
    this.garrisons.set(camp.region, {
      camp,
      source: count === 0 ? from : null,
      soldiers: still ? soldiers.filter(({ leaving }) => !leaving) : soldiers,
    });
  }

  private cameFrom({ region, owner }: Camp): Base | null {
    const fight = this.ended.find(({ to }) => to === region);
    const base = fight && this.garrisons.get(fight.from);
    return base?.camp.owner === owner ? base.camp : null;
  }
  private ended: Fight[] = [];

  update(delta: number, time: number): void {
    for (const fight of this.fights) this.advance(fight, delta);
    this.ended = this.fights.filter(({ age, length }) => age >= length);
    this.fights = this.fights.filter(({ age, length }) => age < length);
    for (const { from, to } of this.ended) {
      for (const region of [from, to]) this.release(region);
    }
    this.ended = [];
    for (const garrison of this.garrisons.values()) this.stand(garrison, delta, time);
  }

  private release(region: number): void {
    const camp = this.waiting.get(region);
    if (!camp || this.fights.some(({ from, to }) => from === region || to === region)) return;
    this.waiting.delete(region);
    this.settle(camp, false);
  }

  private stand(garrison: Garrison, delta: number, time: number): void {
    const { camp, soldiers } = garrison;
    if (camp.owner !== null || soldiers.length > 0) {
      const attack = this.fights.find(({ from }) => from === camp.region);
      const defence = this.fights.find(({ to }) => to === camp.region);
      soldiers.forEach((each, index) => {
        const isFighting = attack !== undefined && !each.hurt && index < 6;
        each.here = Math.min(Math.max(each.here + (each.leaving ? -delta * 1.6 : delta * 4), 0), 1);
        each.down += (Number(each.hurt || each.leaving) - each.down) * Math.min(delta * 7, 1);
        const act = isFighting ? this.charge(attack, each, index) : null;
        const goal = act ?? each.post;
        const [dx, dz] = [goal.x - each.x, goal.z - each.z];
        const far = Math.hypot(dx, dz);
        const step = Math.min(far, WALK * (isFighting ? 1.6 : 1) * delta);
        if (far > 0.001) {
          each.x += (dx / far) * step;
          each.z += (dz / far) * step;
        }
        const isWalking = far > 0.02 && !each.leaving;
        const enemy = attack?.goal ?? defence?.start;
        const facing = isWalking
          ? Math.atan2(dx, dz)
          : enemy
            ? Math.atan2(enemy.x - each.x, enemy.z - each.z)
            : Math.sin(each.phase) * 0.35;
        const turn = Math.atan2(Math.sin(facing - each.yaw), Math.cos(facing - each.yaw));
        each.yaw += turn * Math.min(delta * 10, 1);
        if (act?.hidden) return;
        const stride = isWalking ? Math.abs(Math.sin(time * 13 + each.phase)) * 0.035 : 0;
        const breath = Math.sin(time * 2.2 + each.phase) * 0.03;
        this.crowd.draw(
          'hoplite',
          {
            x: each.x,
            y: (this.heightAt(each.x, each.z) ?? -0.2) + stride + each.down * 0.05,
            z: each.z,
            yaw: each.yaw,
            pitch: (act?.pitch ?? 0) + breath - each.down * 1.4,
            size: each.here * (camp.yard === null ? 1.1 : 0.85),
          },
          this.colorOf(camp.owner),
        );
      });
      garrison.soldiers = soldiers.filter(({ leaving, here }) => !leaving || here > 0);
    }
    const { x, z } = camp.heart;
    const pose = { x: x - 0.02, y: this.heightAt(x, z - 0.1) ?? 0, z: z - 0.1, size: 1.1 };
    this.crowd.draw('standard', pose, this.colorOf(camp.owner));
  }

  /** Where an attacker should be by now, and how it holds itself. */
  private charge(
    { style, start, goal, age, hits, length }: Fight,
    soldier: Soldier,
    index: number,
  ): { x: number; z: number; pitch: number; hidden?: boolean } {
    const way = goal.clone().sub(start).setY(0);
    const aside = new Vector3(-way.z, 0, way.x).normalize();
    const line = (share: number, gap: number) => {
      const spot = start.clone().addScaledVector(way, share).addScaledVector(aside, gap);
      return { x: spot.x, z: spot.z };
    };
    const rank = ((index % 6) - 2.5) * 0.12;
    const since = Math.min(...hits.map((hit) => Math.abs(age - hit)));
    const isDone = age > length - ENDING * 0.6;
    // They ride, sail, or stand back and throw.
    if (style === 'pasture' || style === 'sea')
      return { ...soldier.post, pitch: 0, hidden: !isDone };
    if (isDone) return { ...soldier.post, pitch: 0 };
    if (style === 'farm') {
      const thrust = since < 0.14 ? 0.12 : 0;
      return { ...line(0.62 + thrust, rank * 0.9), pitch: since < 0.14 ? 0.5 : 0.12 };
    }
    const heave = since < 0.5 ? -0.45 + smooth((0.5 - since) * 2) * 0.6 : 0;
    return { ...line(style === 'forest' ? 0.16 : 0.06, rank * 1.4), pitch: heave };
  }

  private advance(fight: Fight, delta: number): void {
    fight.age += delta;
    const { age, hits, style } = fight;
    if (style === 'forest') this.volley(fight);
    if (style === 'quarry') this.hurl(fight);
    if (style === 'pasture') this.ride(fight);
    if (style === 'sea') this.sail(fight);
    const hit = hits[fight.landed];
    if (hit === undefined || age < hit) return;
    fight.landed++;
    this.land(fight);
  }

  /** A blow, as it is felt by whoever is struck. */
  private land({ style, goal, start, to }: Fight): void {
    const near = start.clone().sub(goal).setY(0).setLength(0.16);
    const at = goal
      .clone()
      .add(near)
      .add(new Vector3(0, 0.15, 0));
    const dust = { count: 14, force: 0.9, size: 1.6, life: 0.8, weight: 1.2 };
    if (style === 'quarry') {
      this.sparks.burst(at, '#a49a88', { ...dust, count: 26, force: 1.6, size: 2.2 });
      this.jolt(0.09);
    } else if (style === 'pasture') {
      this.sparks.burst(at, '#c2a878', { ...dust, count: 20 });
      this.jolt(0.04);
    } else if (style === 'forest') this.sparks.burst(at, '#9c8a64', { ...dust, count: 8 });
    if (style !== 'forest') {
      this.sparks.burst(at, '#ffd98a', { count: 12, force: 1.7, life: 0.35, weight: 5 });
    }
    // Whoever is hit is thrown back a little, and finds the way to their post again.
    for (const each of this.garrisons.get(to)?.soldiers ?? []) {
      each.x -= near.x * (0.3 + Math.random() * 0.4);
      each.z -= near.z * (0.3 + Math.random() * 0.4);
    }
  }

  private fly({ start, goal }: Fight, share: number, arch: number, spread: number): Pose {
    const at = (t: number) => {
      const spot = start.clone().lerp(goal, t);
      spot.y += Math.sin(t * Math.PI) * arch + 0.15;
      return spot;
    };
    const [now, next] = [at(share), at(share + 0.01)];
    const step = next.clone().sub(now);
    const side = new Vector3(-step.z, 0, step.x).setLength(spread);
    return {
      x: now.x + side.x,
      y: now.y,
      z: now.z + side.z,
      yaw: Math.atan2(step.x, step.z),
      pitch: -Math.atan2(step.y, Math.hypot(step.x, step.z)),
    };
  }

  /** From a forest: arrows, many at once. */
  private volley(fight: Fight): void {
    for (const hit of fight.hits) {
      for (let arrow = 0; arrow < 9; arrow++) {
        const share = (fight.age - hit + 0.5 - (arrow % 3) * 0.04) / 0.5;
        if (share <= 0 || share >= 1) continue;
        const pose = this.fly(fight, share, 0.9 + (arrow % 4) * 0.1, (arrow - 4) * 0.07);
        this.crowd.draw('arrow', { ...pose, size: 1.2 });
      }
    }
  }

  /** From a quarry: boulders, high and heavy. */
  private hurl(fight: Fight): void {
    for (const hit of fight.hits) {
      for (let stone = 0; stone < 2; stone++) {
        const share = (fight.age - hit + 0.65 - stone * 0.05) / 0.65;
        if (share <= 0 || share >= 1) continue;
        const pose = this.fly(fight, share, 1.5 + stone * 0.2, stone * 0.24 - 0.12);
        this.crowd.draw('boulder', { ...pose, pitch: fight.age * 9, roll: fight.age * 5 });
      }
    }
  }

  /** From a pasture: horsemen, who ride through and circle back for each blow. */
  private ride(fight: Fight): void {
    const { age, hits, length, start, goal, color } = fight;
    const lead = hits[0] ?? 0;
    const way = goal.clone().sub(start).setY(0);
    const reach = way.length();
    const aside = new Vector3(-way.z, 0, way.x).normalize();
    const at = (time: number, gap: number) => {
      // Out in a line, then round and round through whoever stands there, then home.
      const t = time / lead;
      const back = smooth((time - (length - ENDING)) / ENDING);
      const lap = Math.max(0, time - lead) * ((Math.PI * 2) / (BETWEEN_BLOWS * 2));
      const along = t < 1 ? smooth(t * 0.5) * 2 * reach : reach + Math.sin(lap) * 0.28;
      const wide = gap + (t < 1 ? 0 : (1 - Math.cos(lap)) * 0.16);
      const spot = start
        .clone()
        .addScaledVector(way, along / reach)
        .addScaledVector(aside, wide);
      return spot.lerp(start.clone().addScaledVector(aside, gap), back);
    };
    for (let rider = 0; rider < 4; rider++) {
      const [gap, late] = [(rider - 1.5) * 0.17, rider % 2 ? 0.07 : 0];
      const [now, next] = [at(Math.max(age - late, 0), gap), at(age - late + 0.02, gap)];
      const gallop = Math.sin(age * 22 + rider * 1.7);
      const y = (this.heightAt(now.x, now.z) ?? 0) + Math.max(0, gallop) * 0.06;
      const yaw = Math.atan2(next.x - now.x, next.z - now.z);
      this.crowd.draw(
        'rider',
        { x: now.x, y, z: now.z, yaw, pitch: gallop * 0.12, size: 1.15 },
        color,
      );
      if (Math.random() < 0.25) {
        const dust = { count: 1, force: 0.25, size: 1.5, life: 0.6, weight: -0.3 };
        this.sparks.burst(new Vector3(now.x, y, now.z), '#b99f74', dust);
      }
    }
  }

  /** Around the land, along the channel that joins the two coasts. */
  private sail({ age, hits, course, color }: Fight): void {
    if (!course) return;
    const lead = hits[0] ?? 1;
    const home = Math.max(0, 1 - Math.max(0, age - lead) * 2);
    for (const ship of [0, 1, 2]) {
      const share = smooth((age - ship * 0.09) / (lead - 0.2));
      const isOut = share < 0.5;
      const way = course[isOut ? 0 : 1];
      const far = SHORE + (way.reach - SHORE) * (1 - Math.abs(1 - share * 2));
      const spot = alongWay(way, far);
      // The world is so small that they sink behind the horizon, bow first.
      const sunk = smooth((far - way.reach * 0.55) / (way.reach * 0.45));
      this.crowd.draw(
        'ship',
        {
          x: spot.x,
          y: this.seaLevel() + 0.05 - sunk * 0.35,
          z: spot.z,
          yaw: Math.PI / 2 - way.angle + (isOut ? 0 : Math.PI),
          pitch: sunk * (isOut ? 0.7 : -0.7),
          roll: Math.sin(age * 5 + ship) * 0.08,
          size: smooth(share * 12) * home * (1 - sunk) * 1.1,
        },
        color,
      );
    }
  }
}
