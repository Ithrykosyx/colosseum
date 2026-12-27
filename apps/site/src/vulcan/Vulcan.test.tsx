import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@colosseum/core/i18n';
import { AppShell } from '@colosseum/ui/components/AppShell';
import { Exits } from '@/vulcan/Exits';
import { Forge } from '@/vulcan/Forge';
import { Gift } from '@/vulcan/Gift';
import { LEVEL_IDS } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { startMatch, type Result } from '@/vulcan/engine/match';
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

beforeEach(() => {
  // jsdom has no matchMedia.
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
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
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /The colonnade/ }).disabled).toBe(
    false,
  );
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Greek fire/ }).disabled).toBe(true);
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
  const second = () => screen.getByRole<HTMLButtonElement>('button', { name: /The colonnade/ });
  expect(second().disabled).toBe(false);
  await user.click(screen.getByRole('button', { name: 'Open quick access' }));
  await user.click(screen.getByRole('button', { name: 'Restart this app' }));
  expect(second().disabled).toBe(true);
  expect(honorsStore.get()).toEqual({ medals: {}, best: {} });
  expect(strangers({ mode: 'campaign', level: 0 }, ['bolt'])).toEqual(['hammer', 'bolt']);
});

it('keeps what a god lends a secret until the level is open', () => {
  open();
  const vault = () => screen.getByRole('button', { name: /The vault/ }).textContent;
  expect(vault()).toContain('still a secret');
  expect(vault()).not.toContain('Zeus');
  cleanup();
  keepMedal('mist', 1);
  open();
  expect(vault()).toContain('Zeus’ thunderbolt');
  expect(vault()).not.toContain('still a secret');
});

it('counts the medals of each kind in a chapter', () => {
  keepMedal('kindling', 3);
  keepMedal('colonnade', 3);
  keepMedal('steps', 1);
  open();
  const greece = within(screen.getByRole('region', { name: 'Chapter I Greece' }));
  for (const count of ['1/15 Bronze', '0/15 Silver', '2/15 Gold']) greece.getByText(count);
  within(screen.getByRole('region', { name: 'Chapter II Rome' })).getByText('0/15 Gold');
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

it('explains the hammer and each power again on request', async () => {
  const match = startMatch({ goal: 'gold', rounds: 6 }, [{ bot: false, powers: ['winter'] }]);
  const standing = { gold: 1, eagles: [0, 0], pullable: 0 } as const;
  render(
    <I18nProvider>
      <Forge
        state={{ phase: 'flying', match, weapon: 'hammer', volley: 0, standing, held: null }}
        name="Brontes"
        gauge={{ current: null }}
        lastHeat={null}
        onChoose={vi.fn()}
        onPress={vi.fn()}
        onLift={vi.fn()}
      />
    </I18nProvider>,
  );
  await user.click(screen.getByRole('button', { name: 'Hammer: what it does' }));
  await screen.findByText(/let go to throw/);
  await user.click(screen.getByRole('button', { name: 'Demeter’s winter: what it does' }));
  await screen.findByText(/Freezes everything around the mark/);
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
