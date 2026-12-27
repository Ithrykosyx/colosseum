import { seeded, type Random } from '@colosseum/core/random';
import { Arena, TICK, type Happening } from '@/vulcan/engine/arena';
import type { Block, Vec } from '@/vulcan/engine/blocks';
import { choosePull, consider, shotOf, waver, type Plan } from '@/vulcan/engine/computer';
import { nth } from '@/vulcan/engine/lists';
import {
  endTurn,
  startMatch,
  tallyOf,
  type Match,
  type Player,
  type Rules,
  type Standing,
} from '@/vulcan/engine/match';
import { clampHeight, standAt, type View } from '@/vulcan/engine/view';
import type { Weapon } from '@/vulcan/engine/weapons';

/**
 * - `opening`: a look around before the first turn, and `passing` between turns.
 * - `aiming`, `heating`, `pulling`: a person's turn. A computer's is `thinking`, then `heating`.
 * - `flying`: until everything has come to rest.
 */
export type Phase =
  'opening' | 'aiming' | 'heating' | 'pulling' | 'thinking' | 'flying' | 'passing' | 'over';

export interface Setup {
  blocks: Block[];
  rules: Rules;
  players: readonly Player[];
  /** What each player throws at. */
  centers: readonly Vec[];
  seed: number;
}

/** What the page around the arena shows. It is replaced, never changed. */
export interface Snapshot {
  phase: Phase;
  match: Match;
  weapon: Weapon;
  standing: Standing;
  /** The block the tongs are at, if they may take it. */
  held: number | null;
}

/** Seconds from cold to white, and as long back again. */
const HEATING = 1.5;
const PAUSES = { opening: 1.6, passing: 1.4, settled: 0.7 };
/** Of each frame, for a computer to think in. */
const THINKING_MS = 7;
const LEAST_THOUGHT = 1;

const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** One game from its first look around to its end: whose turn it is, their aim and the arena. */
export class Bout {
  readonly arena: Arena;
  readonly setup: Setup;
  /** How high the middle of what stands is, which is what everyone looks at. */
  readonly middle: number;
  aim: Vec;
  heat = 0;
  /** Where each player's last throw left the heat. */
  readonly lastHeat: (number | null)[];
  /** How far between the last two ticks the present is. */
  between = 0;
  private readonly views: View[];
  private readonly random: Random;
  private readonly listeners = new Set<() => void>();
  private current: Snapshot;
  private clock = 0;
  private lag = 0;
  private heatedFor = 0;
  private seen: Happening[] = [];
  private pulled: number | undefined;
  private spent: Weapon = 'hammer';
  private thought: Generator<undefined, Plan | null> | null = null;
  private pullThought: ReturnType<typeof choosePull> | null = null;
  private plan: Plan | null = null;

  constructor(setup: Setup) {
    this.setup = setup;
    this.arena = new Arena(setup.blocks);
    this.random = seeded(setup.seed);
    const top = Math.max(...setup.blocks.map(({ at, size }) => at[1] + size[1] / 2));
    this.middle = (this.arena.deck + top) / 2;
    this.views = setup.players.map((_, index) => ({
      yaw: setup.rules.goal === 'duel' ? (index === 0 ? 180 : 0) : 24,
      height: clampHeight(this.middle + 2.5),
    }));
    this.lastHeat = setup.players.map(() => null);
    this.aim = this.startingAim(0);
    this.current = {
      phase: 'opening',
      match: startMatch(setup.rules, setup.players),
      weapon: 'hammer',
      standing: this.standing(),
      held: null,
    };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly snapshot = (): Snapshot => this.current;

  dispose(): void {
    this.arena.dispose();
  }

  get center(): Vec {
    return nth(this.setup.centers, this.current.match.turn);
  }

  get view(): View {
    return nth(this.views, this.current.match.turn);
  }

  /** Where the anvil stands. */
  get stand(): Vec {
    return standAt(this.center, this.view);
  }

  private get isPersonsTurn(): boolean {
    const { match, phase } = this.current;
    return !nth(match.players, match.turn).bot && (phase === 'aiming' || phase === 'pulling');
  }

  turnView(yaw: number, height: number): void {
    const { match, phase } = this.current;
    if (nth(match.players, match.turn).bot || phase === 'heating') return;
    this.look({ yaw: this.view.yaw + yaw, height: this.view.height + height });
  }

  /** Where a line of sight meets something that can be aimed at. */
  spot(start: Vec, toward: Vec): Vec | null {
    return this.arena.look(start, toward)?.at ?? null;
  }

  aimAt(at: Vec): void {
    if (!this.isPersonsTurn) return;
    const [x, , z] = this.center;
    const away = Math.hypot(at[0] - x, at[2] - z);
    const scale = Math.min(1, 9 / (away || 1));
    this.aim = [
      x + (at[0] - x) * scale,
      Math.min(this.middle * 2 + 4, Math.max(0.3, at[1])),
      z + (at[2] - z) * scale,
    ];
    this.change({ held: this.aimed() });
  }

  /** Moves the mark across and up, as seen by whoever aims. */
  nudge(across: number, up: number): void {
    const yaw = (this.view.yaw * Math.PI) / 180;
    this.aimAt([
      this.aim[0] + Math.cos(yaw) * across,
      this.aim[1] + up,
      this.aim[2] - Math.sin(yaw) * across,
    ]);
  }

  choose(weapon: Weapon): void {
    if (this.current.phase === 'aiming') this.change({ weapon });
  }

  /** Starts heating the hammer, or closes the tongs. */
  begin(): void {
    if (this.current.phase !== 'aiming') return;
    if (this.current.match.rules.goal !== 'tongs') {
      this.heatedFor = 0;
      this.heat = 0;
      this.change({ phase: 'heating' });
      return;
    }
    const { held } = this.current;
    if (held === null) return;
    this.pulled = held;
    this.change({ phase: 'pulling' });
  }

  /** Throws with the heat there is, or opens the tongs. */
  release(): void {
    const { phase, match } = this.current;
    if (nth(match.players, match.turn).bot) return;
    if (phase === 'heating') this.launch();
    else if (phase === 'pulling') {
      this.arena.release();
      this.change({ phase: 'flying' });
    }
  }

  /** Lets time pass, and says what happened in it. */
  advance(seconds: number): Happening[] {
    const passed = Math.min(seconds, 0.1);
    this.clock += passed;
    this.act(passed);
    const news: Happening[] = [];
    if (this.arena.settled && this.current.phase !== 'pulling') {
      this.lag = 0;
      this.between = 1;
      return news;
    }
    this.lag += passed;
    for (; this.lag >= TICK; this.lag -= TICK) {
      if (this.current.phase === 'pulling') this.haul();
      news.push(...this.arena.step());
    }
    this.between = this.lag / TICK;
    this.seen.push(...news);
    if (news.length) this.change({ standing: this.standing() });
    if (this.current.phase === 'pulling' && this.isOut()) {
      this.arena.release();
      this.change({ phase: 'flying' });
    }
    return news;
  }

  private act(passed: number): void {
    const { phase, match } = this.current;
    switch (phase) {
      case 'opening':
      case 'passing':
        if (this.clock > PAUSES[phase]) this.startTurn();
        return;
      case 'thinking':
        this.think();
        return;
      case 'heating': {
        this.heatedFor += passed;
        const cycle = (this.heatedFor / HEATING) % 2;
        this.heat = cycle > 1 ? 2 - cycle : cycle;
        if (this.plan && this.heatedFor >= this.plan.heat * HEATING) {
          this.heat = this.plan.heat;
          this.launch();
        }
        return;
      }
      case 'flying':
        if (!this.arena.settled) this.clock = 0;
        else if (this.clock > PAUSES.settled) this.finishTurn();
        return;
      case 'pulling':
        if (nth(match.players, match.turn).bot && this.clock > 9) {
          this.arena.release();
          this.change({ phase: 'flying' });
        }
        return;
      case 'aiming':
      case 'over':
    }
  }

  private startTurn(): void {
    const { match } = this.current;
    this.plan = null;
    this.pulled = undefined;
    this.seen = [];
    this.heat = 0;
    this.aim = this.startingAim(match.turn);
    if (!nth(match.players, match.turn).bot) {
      this.change({ phase: 'aiming', weapon: 'hammer', held: this.aimed() });
      return;
    }
    if (match.rules.goal === 'tongs') this.pullThought = choosePull(this.arena, this.random);
    else {
      const situation = {
        goal: match.rules.goal,
        own: match.turn,
        center: this.center,
        powers: nth(match.left, match.turn),
      };
      this.thought = consider(this.arena, situation, this.random);
    }
    this.change({ phase: 'thinking', weapon: 'hammer' });
  }

  private think(): void {
    const until = performance.now() + THINKING_MS;
    while (performance.now() < until) {
      if (this.pullThought) {
        const next = this.pullThought.next();
        if (!next.done) continue;
        this.pullThought = null;
        if (next.value) {
          this.pulled = next.value.id;
          this.look({ yaw: next.value.yaw, height: this.view.height });
          this.aim = nth(this.arena.pieces, next.value.id).at;
        }
      } else if (this.thought) {
        const next = this.thought.next();
        if (!next.done) continue;
        this.thought = null;
        const best = next.value ?? {
          view: this.view,
          weapon: 'hammer' as const,
          to: this.startingAim(this.current.match.turn),
          heat: 1,
        };
        this.plan = waver(best, this.center, this.random);
        this.look(this.plan.view);
        this.aim = this.plan.to;
        this.change({ weapon: this.plan.weapon });
      } else break;
      this.clock = 0;
    }
    if (this.thought || this.pullThought || this.clock < LEAST_THOUGHT) return;
    if (this.plan) {
      this.heatedFor = 0;
      this.change({ phase: 'heating' });
    } else
      this.change({
        phase: this.pulled === undefined ? 'flying' : 'pulling',
        held: this.pulled ?? null,
      });
  }

  private launch(): void {
    const { weapon, match } = this.current;
    const shot = this.plan
      ? shotOf(this.plan, this.center)
      : { weapon, from: this.stand, to: this.aim, heat: this.heat };
    this.spent = weapon;
    this.lastHeat[match.turn] = this.heat;
    this.arena.throw(shot);
    this.change({ phase: 'flying' });
  }

  private finishTurn(): void {
    const { match } = this.current;
    const tally = tallyOf(this.seen, this.setup.blocks, this.pulled);
    if (match.rules.goal === 'tongs' && !tally.pulled && !tally.dropped) {
      // Let go of too soon, with nothing lost: the turn goes on.
      this.startTurn();
      return;
    }
    const next = endTurn(match, this.spent, tally, this.standing());
    this.change({
      match: next,
      phase: next.result ? 'over' : next.players.length > 1 ? 'passing' : 'aiming',
    });
    if (next.result) return;
    this.aim = this.startingAim(next.turn);
    if (next.players.length === 1) this.startTurn();
  }

  private look({ yaw, height }: View): void {
    this.views[this.current.match.turn] = { yaw, height: clampHeight(height) };
  }

  private haul(): void {
    if (this.pulled === undefined) return;
    this.arena.pull(this.pulled, minus(this.stand, this.center));
  }

  private isOut(): boolean {
    const piece = this.pulled === undefined ? null : nth(this.arena.pieces, this.pulled);
    return !piece || piece.state === 'gone' || piece.fallen;
  }

  /** The block under the mark, if the tongs may take it. */
  private aimed(): number | null {
    if (this.setup.rules.goal !== 'tongs') return null;
    const hit = this.arena.look(this.stand, minus(this.aim, this.stand));
    return hit && this.arena.isPullable(hit.id) ? hit.id : null;
  }

  /** The first thing in sight, or whatever stands closest if one looks past it all. */
  private startingAim(player: number): Vec {
    const [x, , z] = nth(this.setup.centers, player);
    const middle: Vec = [x, this.middle, z];
    const from = standAt(middle, nth(this.views, player));
    const seen = this.arena.look(from, minus(middle, from));
    if (seen) return seen.at;
    const away = ({ at }: { at: Vec }) => Math.hypot(...minus(at, middle));
    const [closest] = this.arena.pieces
      .filter(
        ({ state, fallen, block }) => state === 'whole' && !fallen && block.kind !== 'adamant',
      )
      .sort((a, b) => away(a) - away(b));
    return closest?.at ?? middle;
  }

  private standing(): Standing {
    const count = (is: (piece: Arena['pieces'][number]) => boolean) =>
      this.arena.pieces.filter((piece) => piece.state === 'whole' && !piece.fallen && is(piece))
        .length;
    const eagles = (side: number) =>
      count(({ block }) => block.kind === 'eagle' && block.side === side);
    return {
      gold: count(({ block }) => block.kind === 'gold'),
      eagles: [eagles(0), eagles(1)],
      pullable:
        this.setup.rules.goal === 'tongs' ? count(({ id }) => this.arena.isPullable(id)) : 0,
    };
  }

  private change(change: Partial<Snapshot>): void {
    if (change.phase) this.clock = 0;
    const isNew = Object.entries(change).some(
      ([key, value]) => this.current[key as keyof Snapshot] !== value,
    );
    if (!isNew) return;
    this.current = { ...this.current, ...change };
    for (const listener of this.listeners) listener();
  }
}
