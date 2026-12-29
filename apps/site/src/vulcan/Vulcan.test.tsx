import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@colosseum/core/i18n';
import { AppShell } from '@colosseum/ui/components/AppShell';
import type { Snapshot } from '@/vulcan/bout';
import { Exits } from '@/vulcan/Exits';
import { Forge } from '@/vulcan/Forge';
import { Gift } from '@/vulcan/Gift';
import { LEVEL_IDS } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { startMatch, type Player, type Result } from '@/vulcan/engine/match';
import type { Power } from '@/vulcan/engine/weapons';
import { Menu } from '@/vulcan/Menu';
import { honorsStore, keepBest, keepMedal, meet, metStore, strangers } from '@/vulcan/save';
import { Verdict } from '@/vulcan/Verdict';
import { Vulcan } from '@/vulcan/Vulcan';

const user = userEvent.setup();

const open = () =>
  render(
    <I18nProvider>
      <Vulcan />
    </I18nProvider>,
  );

/** Shows how the first level of the campaign ended. */
function finish(result: Result, onPlay = vi.fn()) {
  const rules = { goal: 'gold', rounds: 6, medals: [2, 3, 6] } as const;
  const match = { ...startMatch(rules, [{ bot: false, powers: [] }]), taken: [3], result };
  render(
    <I18nProvider>
      <Verdict
        challenge={{ mode: 'campaign', level: 0 }}
        match={match}
        onAgain={vi.fn()}
        onPlay={onPlay}
        onLeave={vi.fn()}
      />
    </I18nProvider>,
  );
  return onPlay;
}

/** Only what is asked with this in it holds. */
const stubMedia = (held: string) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes(held),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));

beforeEach(() => {
  // jsdom has no matchMedia.
  stubMedia('reduced-motion');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  honorsStore.clear();
  metStore.clear();
});

it('opens the next level once there is a medal', () => {
  keepMedal('kindling', 2);
  open();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Kindling.*Silver/ }).disabled).toBe(
    false,
  );
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /The Colonnade/ }).disabled).toBe(
    false,
  );
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Greek Fire/ }).disabled).toBe(true);
});

it('starts from nothing when the app is restarted', async () => {
  keepMedal('kindling', 3);
  keepBest('tongs', 7);
  meet(['hammer', 'bolt']);
  render(
    <AppShell app="vulcan">
      <Vulcan />
    </AppShell>,
  );
  const second = () => screen.getByRole<HTMLButtonElement>('button', { name: /The Colonnade/ });
  expect(second().disabled).toBe(false);
  await user.click(screen.getByRole('button', { name: 'Open quick access' }));
  await user.click(screen.getByRole('button', { name: 'Restart this app' }));
  expect(second().disabled).toBe(true);
  expect(honorsStore.get()).toEqual({ medals: {}, best: {} });
  expect(strangers({ mode: 'campaign', level: 0 }, ['bolt'])).toEqual(['hammer', 'bolt']);
});

it('keeps what a god lends a secret until the level is open', () => {
  open();
  const vault = () => screen.getByRole('button', { name: /The Vault/ }).textContent;
  expect(vault()).toContain('still a secret');
  expect(vault()).not.toContain('Zeus');
  cleanup();
  keepMedal('mist', 1);
  open();
  expect(vault()).toContain('Zeus’ thunderbolt');
  expect(vault()).not.toContain('still a secret');
});

it('counts a better medal as every lesser one in a chapter', () => {
  keepMedal('kindling', 3);
  keepMedal('colonnade', 3);
  keepMedal('steps', 1);
  open();
  const greece = within(screen.getByRole('region', { name: 'Chapter I Greece' }));
  for (const count of ['3/15 Bronze', '2/15 Silver', '2/15 Gold']) greece.getByText(count);
  within(screen.getByRole('region', { name: 'Chapter II Rome' })).getByText('0/15 Gold');
});

it('drops the count of a medal once every level has it, but never that of gold', () => {
  const greece = LEVEL_IDS.slice(0, 15);
  const counts = () => {
    cleanup();
    open();
    const chapter = within(screen.getByRole('region', { name: 'Chapter I Greece' }));
    return chapter.getAllByText(/^\d+\/15 /).map(({ textContent }) => textContent);
  };
  for (const id of greece) keepMedal(id, 1);
  expect(counts()).toEqual(['0/15 Silver', '0/15 Gold']);
  for (const id of greece) keepMedal(id, id === 'steps' ? 2 : 3);
  expect(counts()).toEqual(['14/15 Gold']);
  keepMedal('steps', 3);
  expect(counts()).toEqual(['15/15 Gold']);
});

describe('the ways out of a level', () => {
  const show = (level: number) => {
    const onPlay = vi.fn();
    render(
      <I18nProvider>
        <Exits
          challenge={{ mode: 'campaign', level }}
          onAgain={vi.fn()}
          onPlay={onPlay}
          onLeave={vi.fn()}
        />
      </I18nProvider>,
    );
    return onPlay;
  };

  it('lead on to the next one once it has been won', async () => {
    keepMedal('kindling', 1);
    const onPlay = show(0);
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onPlay).toHaveBeenCalledWith({ mode: 'campaign', level: 1 });
  });

  it('do not skip one that has not been won, nor the last', () => {
    show(0);
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
    cleanup();
    keepMedal(nth(LEVEL_IDS, LEVEL_IDS.length - 1), 3);
    show(LEVEL_IDS.length - 1);
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
  });
});

it('shows each way to play', async () => {
  open();
  const modes = within(screen.getByRole('navigation', { name: 'Ways to play' }));
  await user.click(modes.getByRole('button', { name: 'Castles' }));
  expect(screen.getByRole<HTMLInputElement>('radio', { name: /Timber/ }).checked).toBe(true);
  await user.click(modes.getByRole('button', { name: 'Games' }));
  screen.getByRole('radio', { name: /Tongs/ });
  await user.click(modes.getByRole('button', { name: 'Chaos' }));
  screen.getByRole('radio', { name: /Inferno/ });
});

describe.each(['games', 'chaos'] as const)('who takes part in %s', (tab) => {
  const names = () =>
    screen.getAllByRole('button', { name: /^Remove/ }).map((each) => each.ariaLabel);

  it('is one person at first, and everyone keeps their name when another leaves', async () => {
    const onPlay = vi.fn();
    render(
      <I18nProvider>
        <Menu tab={tab} onTab={vi.fn()} onPlay={onPlay} />
      </I18nProvider>,
    );
    const last = screen.getByRole<HTMLButtonElement>('button', { name: 'Remove Brontes' });
    expect(last.disabled).toBe(true);
    const add = screen.getByRole<HTMLButtonElement>('button', { name: 'Add' });
    for (let count = 0; count < 3; count++) await user.click(add);
    expect(add.disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Remove Steropes' }));
    expect(names()).toEqual(['Remove Brontes', 'Remove Arges', 'Remove Pyracmon']);

    const arges = screen.getByRole('group', { name: 'Arges is played by' });
    await user.click(within(arges).getByRole('radio', { name: 'Person' }));
    await user.click(screen.getByRole('button', { name: 'Begin' }));
    expect(onPlay).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: tab,
        seats: [
          { cyclops: 0, bot: false },
          { cyclops: 2, bot: false },
          { cyclops: 3, bot: true },
        ],
      }),
    );
  });
});

it('says which god lends what, and which blocks are new', async () => {
  const onTake = vi.fn();
  render(
    <I18nProvider>
      <Gift
        weapons={['moon']}
        spares={1}
        news={['bronze']}
        motion={{ 'data-motion': 'shown' }}
        onTake={onTake}
      />
    </I18nProvider>,
  );
  screen.getByRole('heading', { name: 'Artemis lends you the moon' });
  screen.getByText('Bronze');
  const take = screen.getByRole('button', { name: 'Take it' });
  expect(document.activeElement).toBe(take);
  await user.click(take);
  expect(onTake).toHaveBeenCalledOnce();
});

it('hands over the hammer, with nothing to save for later', () => {
  render(
    <I18nProvider>
      <Gift
        weapons={['hammer']}
        spares={0}
        news={[]}
        motion={{ 'data-motion': 'shown' }}
        onTake={vi.fn()}
      />
    </I18nProvider>,
  );
  screen.getByRole('heading', { name: 'Vulcan lends you his hammer' });
  screen.getByText(/let go to throw/);
  expect(screen.queryByText(/save it for later/)).toBeNull();
});

/** The bar at the bottom of a level, for someone who was lent these powers. */
function hold(state: Partial<Snapshot>, powers: Power[]) {
  const match = startMatch({ goal: 'gold', rounds: 6 }, [{ bot: false, powers }]);
  const standing = { gold: 1, eagles: [0, 0], pullable: 0 } as const;
  const onChoose = vi.fn();
  render(
    <I18nProvider>
      <Forge
        state={{
          phase: 'aiming',
          match,
          weapon: 'hammer',
          volley: 0,
          standing,
          held: null,
          ...state,
        }}
        name="Brontes"
        gauge={{ current: null }}
        lastHeat={null}
        onChoose={onChoose}
        onPress={vi.fn()}
        onLift={vi.fn()}
      />
    </I18nProvider>,
  );
  return onChoose;
}

it('explains the hammer and each power again on request', async () => {
  hold({ phase: 'flying' }, ['winter']);
  await user.click(screen.getByRole('button', { name: 'Hammer: what it does' }));
  await screen.findByText(/let go to throw/);
  await user.click(screen.getByRole('button', { name: 'Demeter’s winter: what it does' }));
  await screen.findByText(/Freezes everything around the mark/);
});

describe('the powers on a phone', () => {
  const cycle = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Cycle' });
  beforeEach(() => stubMedia('max-width: 52rem'));

  it('come one at a time, in turn, and begin again after the last', async () => {
    const onChoose = hold({}, ['winter', 'moon']);
    screen.getByRole('button', { name: 'Hammer: what it does' });
    expect(screen.queryByRole('button', { name: /Demeter|Artemis/ })).toBeNull();
    await user.click(cycle());
    expect(onChoose).toHaveBeenLastCalledWith('winter');
    cleanup();
    const again = hold({ weapon: 'moon' }, ['winter', 'moon']);
    await user.click(cycle());
    expect(again).toHaveBeenLastCalledWith('hammer');
  });

  it('cannot be changed between two volleys of one throw', () => {
    hold({ weapon: 'arrows', volley: 1 }, ['arrows']);
    expect(cycle().disabled).toBe(true);
  });

  it('need no button for the next one if there is only the hammer', () => {
    hold({}, []);
    expect(screen.queryByRole('button', { name: 'Cycle' })).toBeNull();
  });
});

it('says so when there is no WebGL, and leads back', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  open();
  await user.click(screen.getByRole('button', { name: /The apprentice/ }));
  await screen.findByText(/lacks WebGL 2/, undefined, { timeout: 4000 });
  await user.click(screen.getByRole('button', { name: 'Leave' }));
  screen.getByRole('button', { name: /The apprentice/ });
});

it('keeps the medal of a level that was won, and goes on to the next', async () => {
  const onPlay = finish({ winners: [0], medal: 2, hearth: false });
  expect(honorsStore.get().medals.kindling).toBe(2);
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(onPlay).toHaveBeenCalledWith({ mode: 'campaign', level: 1 });
});

it('says that the sacred fire fell, and not that the throws ran out', () => {
  finish({ winners: [], medal: null, hearth: true });
  screen.getByText('The sacred fire fell');
  expect(screen.queryByText(/Out of throws/)).toBeNull();
});

it('keeps nothing of a level that was lost', () => {
  finish({ winners: [], medal: null, hearth: false });
  screen.getByText('Still standing');
  expect(honorsStore.get().medals).toEqual({});
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
});

describe('the end of a duel', () => {
  const person = { bot: false, powers: [] };
  const bot = { bot: true, powers: [] };
  const end = (players: readonly [Player, Player], winners: number[]) => {
    const match = {
      ...startMatch({ goal: 'duel', rounds: 20 }, players),
      result: { winners, medal: null, hearth: false },
    };
    render(
      <I18nProvider>
        <Verdict
          challenge={{ mode: 'duel', plan: 0, stuff: 'timber', players }}
          match={match}
          onAgain={vi.fn()}
          onPlay={vi.fn()}
          onLeave={vi.fn()}
        />
      </I18nProvider>,
    );
    return screen.getByRole('heading').textContent;
  };

  it.each([
    ['a person beaten by a computer', [person, bot], [1], 'You Lose'],
    ['a person who beat a computer', [person, bot], [0], 'Brontes wins'],
    ['two people', [person, person], [1], 'Steropes wins'],
    ['a winner who goes by another name', [person, { ...person, cyclops: 2 }], [1], 'Arges wins'],
    ['nobody winning', [person, bot], [], 'Nobody wins alone'],
  ] as const)('is called right for %s', (_, players, winners, title) => {
    expect(end(players, [...winners])).toBe(title);
  });
});
