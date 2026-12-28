import { between, type Random } from '@colosseum/core/random';
import type { Arena, Happening, Piece } from '@/vulcan/engine/arena';
import type { Vec } from '@/vulcan/engine/blocks';
import { nth, pick } from '@/vulcan/engine/lists';
import { tallyOf, type Goal, type Tally } from '@/vulcan/engine/match';
import { minus } from '@/vulcan/engine/shapes';
import { MOON_HEIGHTS, postOf, standAt, within, type View } from '@/vulcan/engine/view';
import { isCharged, type Power, type Shot, type Weapon } from '@/vulcan/engine/weapons';

/** How far a computer's hand strays from the best throw it found, either way. */
export const ERROR = { heat: 0.1, degrees: 3 };

/** How many throws it tries out in its head. */
const TRIES = 20;
const TICKS_AT_ONCE = 6;

export interface Situation {
  goal: Goal;
  /** Which player it is. */
  own: number;
  center: Vec;
  powers: readonly Power[];
  /** What it has already begun to throw, and has to go on with. */
  drawn?: Power | undefined;
}

export interface Plan {
  view: View;
  weapon: Weapon;
  to: Vec;
  heat: number;
}

/** Which ways it tries where it may throw from anywhere. */
const YAWS = [0, 30, -30, 60, -60, 110, -110, 150, -150, 180];

/** What a turn is worth to whoever takes it. */
export function worthOf(tally: Tally, goal: Goal, own: number): number {
  if (goal === 'duel') {
    const [mine, theirs] = own === 0 ? tally.eagles : [tally.eagles[1], tally.eagles[0]];
    return (theirs - mine) * 10 + tally.dropped * 0.05;
  }
  const gold = tally.gold * 10 - tally.gorgons * 12 + tally.dropped * 0.05;
  return tally.hearth ? gold - 200 : gold;
}

const isWanted = ({ state, fallen, block }: Piece, { goal, own }: Situation) =>
  state === 'whole' &&
  !fallen &&
  (goal === 'duel' ? block.kind === 'eagle' && block.side !== own : block.kind === 'gold');

/** Throws worth trying: at what is wanted, what holds it up and what could blow it away. */
function* ideas(arena: Arena, situation: Situation, random: Random): Generator<Plan> {
  const standing = arena.pieces.filter(
    ({ state, fallen, block }) => state === 'whole' && !fallen && block.kind !== 'adamant',
  );
  const wanted = standing.filter((piece) => isWanted(piece, situation));
  const marks = wanted.flatMap((piece) => {
    const under = standing
      .filter(
        ({ at }) =>
          at[1] < piece.at[1] && Math.hypot(at[0] - piece.at[0], at[2] - piece.at[2]) < 1.4,
      )
      .sort((a, b) => b.at[1] - a.at[1]);
    return [piece, ...under.slice(0, 2)];
  });
  const near = (piece: Piece) => wanted.some(({ at }) => Math.hypot(...minus(at, piece.at)) < 4.5);
  marks.push(...standing.filter((piece) => piece.block.kind === 'fire' && near(piece)));
  if (!marks.length) return;

  const post = postOf(situation.goal, situation.own);
  const yaws =
    post.swing < 180 ? [0, -0.5, 0.5, -1, 1].map((share) => post.yaw + share * post.swing) : YAWS;
  for (let i = 0; ; i++) {
    const mark = pick(marks, random);
    const power =
      situation.drawn ??
      (i % 5 === 4 ? situation.powers[Math.floor(random() * situation.powers.length)] : undefined);
    const weapon = power ?? 'hammer';
    const view = {
      yaw: pick(yaws, random),
      height:
        power === 'moon'
          ? between(random, MOON_HEIGHTS.min, MOON_HEIGHTS.max)
          : mark.at[1] + between(random, -1, 5),
    };
    yield {
      weapon,
      view: within(post, view, weapon),
      to: mark.at,
      heat: (power && !isCharged(power)) || random() < 0.6 ? 1 : between(random, 0.55, 1),
    };
  }
}

export const shotOf = ({ view, weapon, to, heat }: Plan, center: Vec): Shot => ({
  weapon,
  from: standAt(center, view),
  to,
  heat,
});

/** Tries one throw out, a little at a time. */
function* foresee(arena: Arena, shot: Shot, center: Vec): Generator<undefined, Happening[]> {
  const trial = arena.fork(center);
  try {
    const all: Happening[] = [];
    trial.throw(shot);
    for (let tick = 0; tick < 300 && !trial.settled; tick++) {
      all.push(...trial.step());
      if (tick % TICKS_AT_ONCE === 0) yield;
    }
    return all;
  } finally {
    trial.dispose();
  }
}

/** Looks for the best throw, giving way after every little step so that nothing stutters. */
export function* consider(
  arena: Arena,
  situation: Situation,
  random: Random,
): Generator<undefined, Plan | null> {
  let best: { plan: Plan; worth: number } | null = null;
  let tried = 0;
  let looked = 0;
  for (const plan of ideas(arena, situation, random)) {
    if (tried >= TRIES || looked++ > TRIES * 12) break;
    const shot = shotOf(plan, situation.center);
    const first = arena.look(shot.from, minus(shot.to, shot.from));
    if (!first || nth(arena.pieces, first.id).block.kind === 'adamant') continue;
    // Something in the way is worth hitting only if it is close to the mark.
    if (Math.hypot(...minus(first.at, plan.to)) > 2.2) continue;
    tried++;
    const happenings = yield* foresee(arena, shot, situation.center);
    const tally = tallyOf(
      happenings,
      arena.pieces.map(({ block }) => block),
    );
    // A power is spent for good, so it has to be worth it.
    const worth =
      worthOf(tally, situation.goal, situation.own) - (plan.weapon === 'hammer' ? 0 : 4);
    if (!best || worth > best.worth) best = { plan, worth };
  }
  return best?.plan ?? null;
}

/** The same throw from an unsteady hand. */
export function waver(plan: Plan, center: Vec, random: Random): Plan {
  const from = standAt(center, plan.view);
  const [x, y, z] = minus(plan.to, from);
  const off = (most: number) => (between(random, -most, most) * Math.PI) / 180;
  const [turn, tilt] = [off(ERROR.degrees), off(ERROR.degrees)];
  const across = Math.hypot(x, z);
  const pitch = Math.atan2(y, across) + tilt;
  const yaw = Math.atan2(x, z) + turn;
  const length = Math.hypot(x, y, z);
  return {
    ...plan,
    to: [
      from[0] + Math.sin(yaw) * Math.cos(pitch) * length,
      from[1] + Math.sin(pitch) * length,
      from[2] + Math.cos(yaw) * Math.cos(pitch) * length,
    ],
    heat: isCharged(plan.weapon)
      ? Math.min(1, Math.max(0, plan.heat * (1 + between(random, -ERROR.heat, ERROR.heat))))
      : plan.heat,
  };
}

/** Which block to pull and which way, or null if there is none. It is found by trying them. */
export function* choosePull(
  arena: Arena,
  random: Random,
): Generator<undefined, { id: number; yaw: number } | null> {
  const free = arena.pieces.filter(({ id }) => arena.isPullable(id));
  let best: { id: number; yaw: number; worth: number } | null = null;
  for (let i = 0; i < 9 && free.length; i++) {
    const { id } = pick(free, random);
    const yaw = Math.floor(random() * 8) * 45;
    const trial = arena.fork([0, 0, 0]);
    let worst = 0;
    let out = false;
    for (let tick = 0; tick < 300 && !(out && trial.settled); tick++) {
      if (!out)
        trial.pull(id, [Math.sin((yaw * Math.PI) / 180), 0, Math.cos((yaw * Math.PI) / 180)]);
      for (const each of trial.step()) {
        if ('id' in each && each.id === id) out = true;
        else if (each.type === 'fell') worst++;
      }
      if (tick % TICKS_AT_ONCE === 0) yield;
    }
    trial.dispose();
    // An unsure eye, so that it does not always see which block is safe.
    const worth = (out ? 0 : -5) - worst + between(random, -0.6, 0.6);
    if (!best || worth > best.worth) best = { id, yaw, worth };
  }
  return best;
}
