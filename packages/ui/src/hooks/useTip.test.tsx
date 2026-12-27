import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MOTION_MS } from '@colosseum/ui/hooks/useLinger';
import { TIP_DELAY, useTip } from '@colosseum/ui/hooks/useTip';

function Control({ name, help }: { name: string | null; help?: string }) {
  const { handlers, tip } = useTip(name, help);
  return (
    <>
      <button type="button" {...handlers}>
        Press
      </button>
      {tip}
    </>
  );
}
function pass(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}
const hover = () => fireEvent.pointerEnter(screen.getByRole('button'), { pointerType: 'mouse' });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('shows the name soon, and what it is for only to whoever stays', () => {
  render(<Control name="Farm" help="Pays when it closes" />);
  hover();
  pass(TIP_DELAY.name - 1);
  expect(screen.queryByText('Farm')).toBeNull();
  pass(1);
  screen.getByText('Farm');
  expect(screen.queryByText('Pays when it closes')).toBeNull();
  pass(1000 - TIP_DELAY.name);
  screen.getByText('Farm');
  screen.getByText('Pays when it closes');
});

it('shows nothing to a pointer that only passes by, and goes when it leaves', () => {
  render(<Control name={null} help="Pays when it closes" />);
  hover();
  pass(900);
  fireEvent.pointerLeave(screen.getByRole('button'));
  pass(5000);
  expect(screen.queryByText('Pays when it closes')).toBeNull();
  hover();
  pass(1000);
  screen.getByText('Pays when it closes');
  fireEvent.pointerLeave(screen.getByRole('button'));
  pass(MOTION_MS);
  expect(screen.queryByText('Pays when it closes')).toBeNull();
});

it('tells a screen reader at once, and uses no tooltip of the browser', () => {
  render(<Control name="Farm" help="Pays when it closes" />);
  const button = screen.getByRole('button');
  expect(button.getAttribute('aria-description')).toBe('Pays when it closes');
  expect(button.hasAttribute('title')).toBe(false);
});
