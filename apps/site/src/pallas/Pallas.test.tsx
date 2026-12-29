import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '@colosseum/core/i18n';
import en from '@colosseum/core/messages/en.json';
import { AppShell } from '@colosseum/ui/components/AppShell';
import { choose } from '@/pallas/engine/bot';
import { newGame, play, replay } from '@/pallas/engine/game';
import { hoplitesOf, spotsOf, stakes } from '@/pallas/engine/peace';
import {
  EMPTY_HAND,
  PATRONS,
  soldiers,
  total,
  type Action,
  type Game,
} from '@/pallas/engine/state';
import type { Mode } from '@/pallas/engine/tiles';
import { seenBy, turnsIn } from '@/pallas/engine/turns';
import { canTruce, heldBy, landOf, marches, targets, zoneOf } from '@/pallas/engine/war';
import { Pallas } from '@/pallas/Pallas';
import { gameStore, roomStore, saveGame } from '@/pallas/save';
import { Trade } from '@/pallas/Trade';

const NAMES = en.pallas.patrons;

const nameIn = (game: Game, player: number) => NAMES[game.players[player]?.patron ?? 'pan'];
/** What can be chosen on the map, but not how it is looked at. */
const marks = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Map of the land' })).getAllByRole('button', { name });
const PLACES = /^(Beside|Extends)/;
const YIELDS = /\d|Gives nothing/;

function open() {
  const view = render(
    <I18nProvider>
      <Pallas />
    </I18nProvider>,
  );
  return { user: userEvent.setup(), ...view };
}

/** Saves a game that the computer has played, for everyone, up to some point. People go by turn. */
function playUntil(
  isThere: (game: Game) => boolean,
  people: number[],
  count = 2,
  seed = 1,
  mode: Mode = 'standard',
) {
  const setup = {
    players: Array.from({ length: count }, (_, index) => ({
      patron: PATRONS[index] ?? 'pan',
      bot: true,
    })),
    length: 'short' as const,
    mode,
    seed,
  };
  newGame(setup).opening.forEach(({ seat }, turn) => {
    const player = setup.players[seat];
    if (player) player.bot = !people.includes(turn);
  });
  let game = newGame(setup);
  const actions: Action[] = [];
  while (!isThere(game)) {
    const action = choose(game);
    const next = action && play(game, action);
    if (!next) throw new Error(`Never got there, but to ${game.phase}`);
    actions.push(action);
    game = next;
  }
  saveGame(setup, actions);
  return game;
}

beforeEach(() => {
  // jsdom has neither, so these also show that the game can be played without a picture.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  // Nor does it know what people prefer. With less motion, dice are not thrown but shown.
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  gameStore.clear();
  roomStore.clear();
  history.replaceState(null, '', '/');
});

it('rolls for the turns, and settles with the keyboard', async () => {
  const { user } = open();
  // Whoever begins, it is a person.
  for (const person of screen.getAllByRole('radio', { name: 'Person' })) await user.click(person);
  await user.click(screen.getByRole('button', { name: 'Begin' }));
  const opening = screen.getByRole('region', { name: 'Who goes first?' });
  expect(within(opening).getAllByRole('listitem')).toHaveLength(3);
  within(opening).getByText('1st');
  expect(screen.queryByText('Choose a corner for your first town.')).toBeNull();

  await user.click(within(opening).getByRole('button', { name: 'Continue' }));
  await screen.findByText('Choose a corner for your first town.');
  expect(screen.queryByRole('region', { name: 'Who goes first?' })).toBeNull();
  screen.getByText(/Your browser cannot draw the land/);
  marks(YIELDS)[0]?.focus();
  await user.keyboard('{Enter}');
  screen.getByText('Now choose where your first road goes.');
  marks(YIELDS)[0]?.focus();
  await user.keyboard(' ');
  expect(gameStore.get()?.actions).toHaveLength(1);
  expect(gameStore.get()?.setup.players[0]).toEqual({ patron: 'nike', bot: false });
});

it('takes everything off the map while the window changes its size, and only then', () => {
  vi.useFakeTimers();
  let resize: () => void = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  const width = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(900);
  playUntil(({ phase }) => phase === 'build', [0, 1]);
  open();
  const isAway = () => document.querySelector('[data-resizing="true"]') !== null;
  const change = (to: number) => {
    width.mockReturnValue(to);
    resize();
  };
  try {
    // It is measured once when it opens, and again when only the room around it changes.
    resize();
    resize();
    expect(isAway()).toBe(false);

    change(800);
    expect(isAway()).toBe(true);
    vi.advanceTimersByTime(400);
    change(700);
    vi.advanceTimersByTime(499);
    expect(isAway()).toBe(true);
    vi.advanceTimersByTime(2);
    expect(isAway()).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

it('offers each player the patrons that nobody else has', async () => {
  const { user } = open();
  await user.click(screen.getByRole('combobox', { name: 'Player 1' }));
  const names = screen.getAllByRole('option').map(({ textContent }) => textContent);
  expect(names).toContain('Nike');
  expect(names).not.toContain('Hades');
  expect(names).toHaveLength(PATRONS.length - 2);
  await user.click(screen.getByRole('option', { name: 'Tyche' }));

  // A new player is given the first that is free, in an order that never changes.
  await user.click(screen.getByRole('button', { name: 'Add' }));
  await user.click(screen.getByRole('button', { name: 'Begin' }));
  expect(gameStore.get()?.setup.players).toEqual([
    { patron: 'tyche', bot: false },
    { patron: 'hades', bot: true },
    { patron: 'persephone', bot: true },
    { patron: 'hestia', bot: true },
  ]);
});

it('seats as many as the length and the tiles allow, and takes the last ones away', async () => {
  const { user } = open();
  const add = screen.getByRole<HTMLButtonElement>('button', { name: 'Add' });
  const choose = (name: RegExp) => user.click(screen.getByRole('radio', { name }));
  const seated = () =>
    screen.getAllByRole('combobox').map(({ textContent }) => textContent.toLowerCase());
  const fill = async () => {
    while (!add.disabled) await user.click(add);
    return seated().length;
  };
  expect(await fill()).toBe(6);
  const first = seated().slice(0, 4);
  await choose(/^Short/);
  expect(seated()).toEqual(first);
  expect(add.disabled).toBe(true);
  await choose(/^Chaos/);
  expect(await fill()).toBe(9);
  await choose(/^Long/);
  expect(seated()).toHaveLength(9);
  await choose(/^StandardLands/);
  expect(seated()).toHaveLength(6);

  await choose(/^Chaos/);
  await fill();
  await user.click(screen.getByRole('button', { name: 'Begin' }));
  expect(gameStore.get()?.setup.players).toHaveLength(9);
});

it('has the rules at hand before the game begins', () => {
  open();
  screen.getByRole('heading', { name: 'Laying tiles' });
});

it('shows whose turns come next, in order', () => {
  const game = playUntil(({ phase, turn }) => phase === 'roll' && turn === 0, [0], 4);
  open();
  const next = screen.getByRole('list', { name: 'Next turns, in order' });
  const names = within(next)
    .getAllByRole('listitem')
    .map(({ textContent }) => textContent);
  expect(names).toEqual([1, 2, 3].map((player) => nameIn(game, player)));
});

it('lets people claim land that is closed from the start', async () => {
  const game = playUntil(({ phase }) => phase === 'stake', [0, 1]);
  const { user } = open();
  screen.getByText('Some land is closed already. Which will you claim?');
  const actions = screen.getByRole('region', { name: 'Your move' });
  const options = within(actions).getAllByRole('button');
  expect(options).toHaveLength(stakes(game).length);
  if (options[0]) await user.click(options[0]);
  expect(gameStore.get()?.actions.at(-1)).toEqual({ type: 'stake', region: stakes(game)[0]?.id });
});

it('goes on where it was left, and shows whose hand it is only to them', async () => {
  const game = playUntil(({ phase, turn }) => phase === 'roll' && turn === 1, [0, 1]);
  const { user } = open();
  expect(screen.queryByRole('list', { name: 'Your goods' })).toBeNull();
  await user.click(screen.getByRole('button', { name: `I am ${nameIn(game, 1)}` }));
  const hand = screen.getByRole('list', { name: 'Your goods' });
  expect(within(hand).getAllByRole('listitem')[0]?.textContent).toBe(
    `${game.players[1]?.hand.wood}wood`,
  );
  // Once over the map, and once below with everything else.
  const [overMap, below] = screen.getAllByRole('button', { name: 'Roll' });
  expect(below).toBeDefined();
  if (overMap) await user.click(overMap);
  expect(gameStore.get()?.actions.at(-1)).toEqual({ type: 'roll' });
});

it('draws a tile from the pile, and turns and lays it from over the map', async () => {
  const canTurn = (game: Game) => {
    const [spot] = spotsOf(game);
    return (spot?.turns.length ?? 0) > 1;
  };
  playUntil(
    (game) => {
      const drawn = game.phase === 'draw' ? play(game, { type: 'draw' }) : null;
      return drawn !== null && canTurn(drawn);
    },
    [0, 1],
  );
  const { user } = open();
  const ready = screen.queryByRole('button', { name: /^I am/ });
  if (ready) await user.click(ready);
  await user.click(screen.getByRole('button', { name: 'Draw a tile' }));
  expect(gameStore.get()?.actions.at(-1)).toEqual({ type: 'draw' });

  const map = within(screen.getByRole('group', { name: 'Map of the land' }));
  const [place] = marks(PLACES);
  if (place) await user.click(place);
  // Once over the tile, and once below with a word beside the icon.
  expect(screen.getAllByRole('button', { name: 'Rotate' })).toHaveLength(2);
  await user.click(map.getByRole('button', { name: 'Rotate' }));
  await user.click(map.getByRole('button', { name: 'Lay it here' }));
  const [laid] = gameStore.get()?.actions.slice(-1) ?? [];
  expect(laid).toMatchObject({ type: 'lay' });
  expect(laid?.type === 'lay' && laid.turn).not.toBe(0);
});

it('offers no turning where a tile fits in one way only', async () => {
  const isStuck = (game: Game) => {
    const [spot] = spotsOf(game);
    return spot?.turns.length === 1;
  };
  playUntil((game) => game.phase === 'explore' && isStuck(game), [0, 1]);
  const { user } = open();
  const ready = screen.queryByRole('button', { name: /^I am/ });
  if (ready) await user.click(ready);
  const [place] = marks(PLACES);
  if (place) await user.click(place);
  expect(screen.getAllByRole('button', { name: 'Lay it here' })).toHaveLength(2);
  expect(screen.queryByRole('button', { name: 'Rotate' })).toBeNull();
});

it('shows how many hoplites are left', () => {
  const game = playUntil(({ phase, hoplites }) => phase === 'roll' && hoplites.length > 2, [0], 2);
  open();
  const all = hoplitesOf(game, 0);
  const left = all - game.hoplites.filter(({ player }) => player === 0).length;
  screen.getByRole('img', { name: `${left} of ${all} hoplites left to place` });
});

it('shows how many cards and hoplites everyone has, but not which cards', () => {
  const game = playUntil(({ phase, turn }) => phase === 'roll' && turn === 0, [0], 3);
  open();
  const standings = screen.getByRole('list', { name: 'How everyone is doing' });
  const rows = within(standings).getAllByRole('listitem');
  expect(rows).toHaveLength(3);
  rows.forEach((row, player) => {
    const cards = total(game.players[player]?.hand ?? EMPTY_HAND);
    const away = game.hoplites.filter((each) => each.player === player).length;
    expect(row.textContent).toContain(`${cards} card`);
    expect(row.textContent).toContain(`${hoplitesOf(game, player) - away} hoplite`);
    expect(row.textContent).not.toMatch(/wood|stone|wool|food|gold/);
  });
});

it('slides the rules out and in', async () => {
  playUntil(({ phase }) => phase === 'roll', [0, 1]);
  const { user } = open();
  const tab = screen.getByRole('button', { name: 'Quick rules' });
  expect(tab.getAttribute('aria-expanded')).toBe('false');
  await user.click(tab);
  expect(tab.getAttribute('aria-expanded')).toBe('true');
  await user.click(tab);
  expect(tab.getAttribute('aria-expanded')).toBe('false');
});

it('opens one drawer at a time on a narrow screen, where they share a side', async () => {
  playUntil(({ phase }) => phase === 'roll', [0, 1]);
  const { user } = open();
  const [rules, score] = ['Quick rules', 'Score'].map((name) =>
    screen.getByRole('button', { name }),
  );
  if (!rules || !score) throw new Error('There are no tabs');
  await user.click(rules);
  await user.click(score);
  expect(score.getAttribute('aria-expanded')).toBe('true');
  expect(rules.getAttribute('aria-expanded')).toBe('false');
});

it('ends the peace without opening the score, and counts land from then on', async () => {
  // The last move before the land is judged, so that the end of peace is seen.
  playUntil(
    (game) => game.phase === 'last' && play(game, { type: 'end' })?.phase === 'verdict',
    [0, 1],
  );
  const { user } = open();
  const ready = screen.queryByRole('button', { name: /^I am/ });
  if (ready) await user.click(ready);
  await user.click(screen.getByRole('button', { name: 'End turn' }));
  screen.getByText(/^All land is laid\./);
  const tab = screen.getByRole('button', { name: 'Score' });
  expect(tab.getAttribute('aria-expanded')).toBe('false');
  await user.click(tab);
  screen.getByText(/Worth of the land held/);
  await user.click(screen.getByRole('button', { name: 'To War' }));
  screen.getByText(/to place. Choose one of your zones/);
});

it('keeps trade locked on the first turn, and opens it on the second', () => {
  const trade = () => screen.getByRole('button', { name: 'Trade' });
  playUntil(({ phase, turns }) => phase === 'build' && turns === 0, [0]);
  const { unmount } = open();
  expect(trade()).toHaveProperty('disabled', true);
  expect(screen.queryByText('You can trade from now on.')).toBeNull();
  unmount();

  playUntil(({ phase, turns }) => phase === 'build' && turns === 2, [0]);
  open();
  expect(trade()).toHaveProperty('disabled', false);
  screen.getByText('You can trade from now on.');
});

it('keeps the buttons of a turn there while someone else plays', () => {
  playUntil(({ phase, turn }) => phase === 'roll' && turn === 1, [0]);
  open();
  for (const name of ['Trade', 'End turn']) {
    expect(screen.getByRole('button', { name })).toHaveProperty('disabled', true);
  }
});

const shown = (name: string) => screen.getByRole('combobox', { name }).textContent;

it('begins a trade with the best deal there is, for what is missing', () => {
  const game = playUntil(({ phase, turns }) => phase === 'build' && turns === 2, [0]);
  const [first] = game.players;
  if (first) first.hand = { wood: 1, stone: 5, wool: 4, food: 0, gold: 1 };
  render(
    <I18nProvider>
      <Trade game={{ ...game, deeds: [] }} act={vi.fn()} onBack={vi.fn()} />
    </I18nProvider>,
  );
  expect([shown('Trade with'), shown('Offer'), shown('Receive')]).toEqual([
    'Market',
    '3 Stone',
    'Food',
  ]);
});

it.each([
  ['standard', 6],
  ['chaos', 0],
] as const)('keeps what is drawn on a turned tile upright on %s tiles only', (mode, count) => {
  playUntil(({ phase }) => phase === 'explore', [0], 2, 1, mode);
  const { container } = open();
  expect(container.querySelector('[class*="spun"]')).not.toBeNull();
  expect(container.querySelectorAll('[class*="spun"] [class*="upright"]')).toHaveLength(count);
});

it('titles the card of those who take part', () => {
  open();
  const card = within(screen.getByRole('region', { name: 'Contestants' }));
  expect(card.getAllByRole('radio', { name: 'Person' }).length).toBeGreaterThan(1);
});

it('shows only points on a phone until the standings are pressed', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width: 40rem'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  playUntil(({ phase }) => phase === 'build', [0]);
  const { user } = open();
  const area = screen.getByRole('button', { name: 'How everyone is doing' });
  const more = () => screen.getByRole('list', { name: 'How everyone is doing' }).dataset.more;
  expect([area.getAttribute('aria-expanded'), more()]).toEqual(['false', 'false']);
  await user.click(area);
  expect([area.getAttribute('aria-expanded'), more()]).toEqual(['true', 'true']);
  await user.click(area);
  expect(more()).toBe('false');
});

it('says nothing about chaos but its name', () => {
  open();
  const tiles = within(screen.getByRole('group', { name: 'Tiles' }));
  expect(tiles.getByRole('radio', { name: /^Chaos/ }).closest('label')?.textContent).toBe('Chaos');
});

it('has nobody but the market to trade with on chaos tiles', async () => {
  const at = ({ phase, turns }: Game) => phase === 'build' && turns === 2;
  const game = playUntil(at, [0], 2, 1, 'chaos');
  const [first] = game.players;
  if (first) first.hand = { ...EMPTY_HAND, stone: 5 };
  const act = vi.fn();
  render(
    <I18nProvider>
      <Trade game={{ ...game, deeds: [] }} act={act} onBack={vi.fn()} />
    </I18nProvider>,
  );
  expect(screen.queryByRole('combobox', { name: 'Trade with' })).toBeNull();
  expect(shown('Offer')).toBe('3 Stone');
  await userEvent.click(screen.getByRole('button', { name: 'Exchange' }));
  expect(act).toHaveBeenCalledWith(expect.objectContaining({ type: 'exchange', give: 'stone' }));
});

it('keeps an offer for the next player, and makes it to each only once a turn', async () => {
  let game = playUntil(({ phase, turns }) => phase === 'build' && turns === 3, [0], 3);
  // The others have nothing, so they refuse whatever they are asked for.
  game.players.forEach((player, index) => {
    player.hand = { wood: 0, stone: 0, wool: 0, food: index === game.turn ? 2 : 0, gold: 0 };
  });
  const user = userEvent.setup();
  const act = (...actions: Action[]) => {
    for (const action of actions) game = play(game, action) ?? game;
    rerender(trading());
  };
  const trading = () => (
    <I18nProvider>
      <Trade game={game} act={act} onBack={vi.fn()} />
    </I18nProvider>
  );
  const { rerender } = render(trading());
  const [one, other] = [nameIn(game, (game.turn + 1) % 3), nameIn(game, (game.turn + 2) % 3)];
  const ask = async (name: string) => {
    await user.click(screen.getByRole('combobox', { name: 'Trade with' }));
    await user.click(screen.getByRole('option', { name }));
  };
  const side = (name: string) => within(screen.getByRole('group', { name }));
  const canPropose = () =>
    !screen.getByRole<HTMLButtonElement>('button', { name: 'Propose' }).disabled;

  await ask(one);
  await user.click(side('Offer').getByRole('button', { name: 'More food' }));
  await user.click(side('Receive').getByRole('button', { name: 'More wool' }));
  await user.click(screen.getByRole('button', { name: 'Propose' }));
  screen.getByText(`${one} does not want that.`);
  expect(canPropose()).toBe(false);

  await ask(other);
  expect(screen.queryByText(/does not want that/)).toBeNull();
  side('Offer').getByRole('img', { name: 'food: 1' });
  side('Receive').getByRole('img', { name: 'wool: 1' });
  expect(canPropose()).toBe(true);

  await ask(one);
  screen.getByText(`You have already offered ${one} that this turn.`);
  expect(canPropose()).toBe(false);
  await user.click(side('Offer').getByRole('button', { name: 'More food' }));
  expect(canPropose()).toBe(true);
});

it('shows both sides of an offer to whoever has to answer it', async () => {
  let game = playUntil(({ phase, turns }) => phase === 'build' && turns === 3, [0, 1, 2], 3);
  const other = (game.turn + 1) % 3;
  const [asker, asked] = [nameIn(game, game.turn), nameIn(game, other)];
  game.players.forEach((player, index) => {
    const wool = index === other ? 1 : 0;
    player.hand = { wood: 0, stone: 0, wool, food: index === game.turn ? 2 : 0, gold: 0 };
  });
  const user = userEvent.setup();
  const act = vi.fn((...actions: Action[]) => {
    for (const action of actions) game = play(game, action) ?? game;
    rerender(trading());
  });
  const trading = () => (
    <I18nProvider>
      <Trade game={game} act={act} onBack={vi.fn()} />
    </I18nProvider>
  );
  const { rerender } = render(trading());
  const more = async (side: string, good: string) => {
    const group = within(screen.getByRole('group', { name: side }));
    await user.click(group.getByRole('button', { name: `More ${good}` }));
  };
  const accept = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Accept' });
  await user.click(screen.getByRole('combobox', { name: 'Trade with' }));
  await user.click(screen.getByRole('option', { name: asked }));
  await more('Offer', 'food');
  await more('Offer', 'food');
  await more('Receive', 'wool');
  await more('Receive', 'wool');
  await user.click(screen.getByRole('button', { name: 'Propose' }));
  screen.getByText(`${asked}, ${asker} offers you a trade.`);
  screen.getByRole('img', { name: 'You receive: 2 food' });
  screen.getByRole('img', { name: 'You provide: 2 wool' });
  // They have one, so all they can do is refuse.
  expect(accept().disabled).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Refuse' }));
  screen.getByText(`${asked} does not want that.`);

  const receive = within(screen.getByRole('group', { name: 'Receive' }));
  await user.click(receive.getByRole('button', { name: 'Less wool' }));
  await user.click(screen.getByRole('button', { name: 'Propose' }));
  await user.click(accept());
  expect(game.players[other]?.hand).toMatchObject({ wool: 0, food: 2 });
});

it('can end where the peace does, and the most points win', async () => {
  const game = playUntil(({ phase }) => phase === 'verdict', [0, 1]);
  const { user } = open();
  await user.click(screen.getByRole('button', { name: 'End Here' }));
  const best = game.players.reduce((one, other) => (other.score > one.score ? other : one));
  screen.getByText(`${NAMES[best.patron]} wins.`);
  screen.getByText(/The land stays at peace/);
});

it('makes a truce once the other player has agreed', async () => {
  const isReady = (game: Game) =>
    game.phase === 'levy' && canTruce(game, game.turn, (game.turn + 1) % 3);
  const game = playUntil(isReady, [0, 1, 2], 3);
  const partner = (game.turn + 1) % 3;
  const other = nameIn(game, partner);
  const { user } = open();
  await user.click(screen.getByRole('button', { name: 'Truce' }));
  await user.click(screen.getByRole('button', { name: other }));
  await user.click(screen.getByRole('button', { name: 'Refuse' }));
  screen.getByText(`${other} sees no need for a truce.`);
  await user.click(screen.getByRole('button', { name: 'Cancel' }));

  await user.click(screen.getByRole('button', { name: 'Truce' }));
  await user.click(screen.getByRole('button', { name: other }));
  await user.click(screen.getByRole('button', { name: 'Accept' }));
  expect(gameStore.get()?.actions.at(-1)).toEqual({ type: 'truce', with: partner });
  expect(screen.queryByRole('button', { name: 'Truce' })).toBeNull();
  expect(screen.getAllByText(/^At truce with/)).toHaveLength(2);
});

it('asks for three zones before Hera protects any', async () => {
  const isReady = ({ phase, turn, war, players }: Game) =>
    phase === 'levy' &&
    turn === 0 &&
    war !== null &&
    heldBy(war, 0).length > 3 &&
    players[0]?.favors.includes('hera') === true;
  const game = playUntil(isReady, [0], 2, 4);
  const { user } = open();
  await user.click(screen.getByRole('button', { name: 'Hera' }));
  const zones = marks(/, \d+$/);
  const protect = (count: number) =>
    screen.getByRole<HTMLButtonElement>('button', {
      name: `Protect ${count} ${count === 1 ? 'zone' : 'zones'} of 3`,
    });
  expect(protect(0).disabled).toBe(true);
  for (const zone of zones.slice(0, 2)) await user.click(zone);
  expect(protect(2).disabled).toBe(true);
  for (const zone of zones.slice(2, 4)) await user.click(zone);
  // A fourth takes the place of the first.
  const isChosen = (zone: HTMLElement) => zone.getAttribute('aria-pressed') === 'true';
  expect(zones.slice(0, 4).map(isChosen)).toEqual([false, true, true, true]);
  await user.click(protect(3));
  const mine = game.war ? heldBy(game.war, 0).map(({ region }) => region) : [];
  expect(gameStore.get()?.actions.at(-1)).toEqual({
    type: 'invoke',
    god: 'hera',
    regions: mine.slice(1, 4),
  });
  expect(screen.queryByRole('button', { name: 'Hera' })).toBeNull();
});

it('offers no truce to the last two', () => {
  playUntil(({ phase }) => phase === 'levy', [0, 1]);
  open();
  screen.getByText(/to place. Choose one of your zones/);
  expect(screen.queryByRole('button', { name: 'Truce' })).toBeNull();
});

/** What a zone is called on the map: its land, whose it is and how many stand there. */
const zoneName = (game: Game, region: number) => {
  const zone = zoneOf(game, region);
  const owner = zone?.owner ?? null;
  const name = owner === null ? 'the Grey' : nameIn(game, owner);
  const land = en.pallas.lands[landOf(game, region)];
  return `${land}, ${name}, ${zone ? soldiers(zone) : 0}`;
};
const isMark = (name: string) => (label: string) => label === name || label.startsWith(`${name} ·`);
const pressed = (name: string) =>
  screen
    .getAllByRole('button', { name: isMark(name) })
    .some((mark) => mark.getAttribute('aria-pressed') === 'true');

it('names both ends of an attack, and goes on from the zone that was taken', async () => {
  const strikeIn = (game: Game) => {
    const action = game.phase === 'attack' && game.turn === 0 ? choose(game) : null;
    return action?.type === 'strike' ? action : null;
  };
  const isTaken = (game: Game) => {
    const action = strikeIn(game);
    const next = action && play(game, action);
    if (next?.phase !== 'occupy') return false;
    // There must be more to do from there, or nothing would be chosen.
    const base = zoneOf(next, action?.from ?? -1);
    const after = play(next, { type: 'occupy', count: base ? soldiers(base) - 1 : 1 });
    return after?.phase === 'attack' && targets(after, action?.to ?? -1).length > 0;
  };
  const game = playUntil(isTaken, [0, 1]);
  const action = strikeIn(game);
  if (!action) throw new Error('There was no strike');
  const { user } = open();
  const pick = async (region: number) => {
    const [mark] = screen.getAllByRole('button', { name: isMark(zoneName(game, region)) });
    if (mark) await user.click(mark);
  };
  screen.getByText(/^Drag one of your armies/);
  await pick(action.from);
  expect(pressed(zoneName(game, action.from))).toBe(true);
  await pick(action.to);
  screen.getByText(/\d+% to win/);
  await user.click(screen.getByRole('button', { name: 'Strike' }));
  expect(gameStore.get()?.actions.at(-1)).toEqual(action);

  await user.click(screen.getByRole('button', { name: /^Move \d+ in$/ }));
  const { setup, actions } = gameStore.get() ?? {};
  const after = setup && actions ? replay(setup, actions).game : game;
  expect(pressed(zoneName(after, action.to))).toBe(true);
});

it('marches only once that was chosen, so that a click on an own zone never means both', async () => {
  const wayIn = (game: Game) => {
    if (game.phase !== 'attack' || game.turn !== 0 || !game.war) return null;
    const names = game.war.zones.map(({ region }) => zoneName(game, region));
    const isKnown = (region: number) =>
      names.filter((name) => name === zoneName(game, region)).length === 1;
    const ways = heldBy(game.war, 0).flatMap(({ region: from }) =>
      marches(game, from).map((to) => ({ from, to })),
    );
    return ways.find(({ from, to }) => isKnown(from) && isKnown(to)) ?? null;
  };
  const game = playUntil((each) => wayIn(each) !== null, [0, 1]);
  const way = wayIn(game);
  if (!way) throw new Error('There was no way to march');
  const { user } = open();
  await user.click(screen.getByRole('button', { name: zoneName(game, way.from) }));
  await user.click(screen.getByRole('button', { name: 'March' }));
  await user.click(screen.getByRole('button', { name: zoneName(game, way.to) }));
  await user.click(screen.getByRole('button', { name: /^March with \d+$/ }));
  expect(gameStore.get()?.actions.at(-1)).toMatchObject({ type: 'march', ...way });
});

it('skips to the war from the console, and only once', async () => {
  playUntil(({ phase }) => phase === 'roll', [0, 1]);
  const { user } = open();
  await user.keyboard('~');
  const command = screen.getByLabelText('Command');
  await user.type(command, 'skip_stage_2{Enter}');
  screen.getByText('Unknown command.');
  expect(screen.queryByText('Done.')).toBeNull();
  await user.type(command, 'skip_stage_1{Enter}');
  screen.getByText('Done.');
  screen.getByText(/to place. Choose one of your zones/);
  await user.type(command, 'skip_stage_1{Enter}');
  screen.getByText('Not possible right now.');
});

it('goes back to the players when the app is restarted', async () => {
  playUntil(({ phase }) => phase === 'roll', [0, 1]);
  const user = userEvent.setup();
  render(
    <AppShell app="pallas">
      <Pallas />
    </AppShell>,
  );
  expect(screen.queryByRole('button', { name: 'Begin' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Open quick access' }));
  await user.click(screen.getByRole('button', { name: 'Restart this app' }));
  screen.getByRole('button', { name: 'Begin' });
  expect(gameStore.get()).toBeNull();
});

it('gives a game up only when asked twice', async () => {
  playUntil(({ phase }) => phase === 'roll', [0, 1]);
  const { user } = open();
  await user.click(screen.getByRole('button', { name: 'Score' }));
  await user.click(screen.getByRole('button', { name: 'New game' }));
  expect(gameStore.get()).not.toBeNull();
  await user.click(screen.getByRole('button', { name: 'Give up this game?' }));
  expect(gameStore.get()).toBeNull();
  screen.getByRole('button', { name: 'Begin' });
});

/** A relay that never answers, so that no test goes out to the internet. */
class Silent {
  static OPEN = 1;
  readyState = 0;
  close = () => undefined;
}

it('opens a room with the same seats, and leads back to it from its address', async () => {
  vi.stubGlobal('WebSocket', Silent);
  const { user, unmount } = open();
  await user.click(screen.getByRole('button', { name: 'Summon Rivals' }));
  await screen.findByRole('region', { name: 'Invitation to Pallas' });
  const code = roomStore.get()?.code;
  expect(location.pathname).toBe(`/${code}`);
  expect(roomStore.get()?.game.seats.map(({ patron, bot }) => [patron, bot])).toEqual([
    ['nike', false],
    ['hades', true],
    ['persephone', true],
  ]);

  // A seat for a person has to be taken before anyone can begin.
  const begin = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Begin' });
  await user.click(screen.getAllByRole('radio', { name: 'Person' })[0] ?? begin());
  expect(begin().disabled).toBe(true);
  await user.click(screen.getAllByRole('radio', { name: 'Homunculus' })[0] ?? begin());
  await user.click(begin());
  await screen.findByRole('region', { name: 'Who goes first?' });
  // The game of the room is not the one on this device.
  expect(gameStore.get()).toBeNull();

  unmount();
  open();
  await screen.findByRole('list', { name: 'How everyone is doing' });
  expect(location.pathname).toBe(`/${code}`);
});

it('goes to a room whose code is typed, and back', async () => {
  vi.stubGlobal('WebSocket', Silent);
  const { user } = open();
  await user.type(screen.getByLabelText('Room code'), 'bcd fgh{Enter}');
  await screen.findByText('Looking for room BCDFGH…');
  expect(location.pathname).toBe('/BCDFGH');
  await user.click(screen.getByRole('button', { name: 'Back' }));
  screen.getByRole('button', { name: 'Begin' });
  expect(location.pathname).toBe('/');
});

it('lets homunculi play while a person takes their time, each with a turn of their own', async () => {
  const game = playUntil(({ phase }) => phase === 'roll', [0], 8, 5, 'chaos');
  expect(turnsIn(game)).toEqual([0, 2, 4, 6]);
  vi.useFakeTimers({ shouldAdvanceTime: true });
  open();
  const now = () => {
    const saved = gameStore.get();
    if (!saved) throw new Error('Nothing is saved');
    return replay(saved.setup, saved.actions).game;
  };
  // All of them are named, and so is whoever comes after them.
  expect(
    within(screen.getByRole('list', { name: 'Next turns, in order' }))
      .getAllByRole('listitem')
      .map(({ textContent }) => textContent),
  ).toEqual([1, 3, 5, 7].map((player) => nameIn(game, player)));
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  // They have ended their turns, and wait for the person, who can still roll.
  expect(turnsIn(now())).toEqual([0]);
  expect(seenBy(now(), 0).phase).toBe('roll');
  const [roll] = screen.getAllByRole('button', { name: 'Roll' });
  if (roll) fireEvent.click(roll);
  expect(gameStore.get()?.actions.at(-1)).toEqual({ type: 'roll', by: 0 });
  vi.useRealTimers();
});

it('shows whose turn is on show, and not the tile that someone else has drawn', async () => {
  const game = playUntil(({ phase }) => phase === 'roll', [0], 8, 5, 'chaos');
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { container } = open();
  // The name stands beside the crest it belongs to, before those of the others.
  const name = screen
    .getAllByText(nameIn(game, 0))
    .find(({ tagName, parentElement }) => tagName === 'STRONG' && parentElement?.matches('header'));
  expect(name?.previousElementSibling?.textContent).toBe(nameIn(game, 0));
  expect(name?.nextElementSibling?.textContent).toBe(nameIn(game, 2));

  const saved = () => {
    const kept = gameStore.get();
    return kept && replay(kept.setup, kept.actions).game;
  };
  for (let waited = 0; !saved()?.drawn && waited < 20_000; waited += 100) {
    await act(() => vi.advanceTimersByTimeAsync(100));
  }
  expect(saved()?.drawn).toBeTruthy();
  expect(container.querySelector('[class*="reveal"]')).toBeNull();
  vi.useRealTimers();
});

it.each([
  ['standard', /latestNews/],
  ['chaos', /unseen/],
] as const)('tells the latest news on %s tiles where it belongs', (mode, place) => {
  playUntil(({ phase, turns }) => phase === 'roll' && turns > 3, [0], 2, 1, mode);
  open();
  const news = screen
    .getAllByRole('status')
    .find(({ parentElement }) => /latestNews|unseen/.test(parentElement?.className ?? ''));
  // It is always there to be read out, but on chaos tiles it is not seen.
  expect(news?.textContent).not.toBe('');
  expect(news?.parentElement?.className).toMatch(place);
});

it('hands the device on between two people who play at the same time', async () => {
  const game = playUntil(({ phase }) => phase === 'roll', [0, 2], 8, 5, 'chaos');
  const { user } = open();
  await user.click(screen.getByRole('button', { name: `I am ${nameIn(game, 0)}` }));
  await user.click(screen.getAllByRole('button', { name: 'Roll' })[0] ?? document.body);
  expect(gameStore.get()?.actions.some(({ type, by }) => type === 'roll' && by === 0)).toBe(true);
  // The other one has their turn as soon as this one has ended theirs, and not before.
  expect(screen.queryByRole('button', { name: `I am ${nameIn(game, 2)}` })).toBeNull();
});
