import { Board, isSliver, turned } from '@/pallas/engine/board';
import { chance, shuffle } from '@/pallas/engine/dice';
import { neighbour, SIDES, type Hex } from '@/pallas/engine/hex';
import type { Game } from '@/pallas/engine/state';
import { DECKS, LANDS, TURN_STEP, type Design, type Mode, type Tile } from '@/pallas/engine/tiles';

const MIDDLE: Hex = { q: 0, r: 0 };
const PLACES = [MIDDLE, ...SIDES.map((side) => neighbour(MIDDLE, side))];
/** Seven of these are dealt, one for each tile. */
const NUMBERS = [3, 4, 5, 6, 8, 9, 10, 11];
/** Of the 42 sides there are, so that every good can be had from the start. */
const FEWEST_SIDES = 5;

/** As many lands as one tile can have, which goes in the middle. */
const MOST_LANDS: Record<Mode, number> = { standard: 3, chaos: 4 };

/**
 * The seven tiles a game begins with: another land every time, a varied one in the middle, and no
 * land that is closed on a single tile. Every land meets only its own kind.
 */
export function homeland(dice: Pick<Game, 'seed'>, mode: Mode): Tile[] {
  const plain = DECKS[mode].filter(({ temple }) => temple === null);
  const step = TURN_STEP[mode];
  const numbers = shuffle(dice, NUMBERS);
  for (;;) {
    const mixed = shuffle(dice, plain);
    // Whatever is tried first is laid if it fits, so the middle one must come first.
    const middle = mixed.findIndex(({ lands }) => new Set(lands).size === MOST_LANDS[mode]);
    const designs = [...mixed.splice(middle, 1), ...mixed].map((design) => ({
      ...design,
      lands: turned(design, Math.floor((chance(dice) * 6) / step) * step),
    }));
    const tiles = lay(designs, numbers, step);
    const sides = tiles.flatMap(({ lands }) => lands);
    const isFair = LANDS.every(
      (land) => sides.filter((each) => each === land).length >= FEWEST_SIDES,
    );
    if (tiles.length < PLACES.length || !isFair) continue;
    if (!new Board(tiles).regions.some(isSliver)) return tiles;
  }
}

/** Puts the first design that fits on each place, and stops where none does. */
function lay(designs: readonly Design[], numbers: readonly number[], step: number): Tile[] {
  const left = [...designs];
  const tiles: Tile[] = [];
  for (const place of PLACES) {
    const board = new Board(tiles);
    const turnOf = (design: Design) =>
      SIDES.find(
        (turn) =>
          turn % step === 0 &&
          (tiles.length === 0 ||
            (board.fits(design, place, turn) && board.seams(design, place, turn) === 0)),
      );
    const index = left.findIndex((design) => turnOf(design) !== undefined);
    const [design] = index < 0 ? [] : left.splice(index, 1);
    if (!design) break;
    const lands = turned(design, turnOf(design) ?? 0);
    tiles.push({ ...place, lands, temple: null, number: numbers[tiles.length] ?? null });
  }
  return tiles;
}
