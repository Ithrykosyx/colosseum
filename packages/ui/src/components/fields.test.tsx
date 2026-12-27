import { useState, type ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '@colosseum/core/messages/en.json';
import { ColorField } from '@colosseum/ui/components/ColorField';
import { NumberField } from '@colosseum/ui/components/NumberField';
import { TextField } from '@colosseum/ui/components/TextField';
import { TimeField } from '@colosseum/ui/components/TimeField';
import { Unfold } from '@colosseum/ui/components/Unfold';
import { MOTION_MS } from '@colosseum/ui/hooks/useLinger';

afterEach(cleanup);

const renderInEnglish = (children: ReactNode) =>
  render(
    <IntlProvider locale="en" messages={en} timeZone="UTC">
      {children}
    </IntlProvider>,
  );

describe('NumberField', () => {
  it.each([
    ['1200', 1200],
    ['99999', 6000],
    ['1', 256],
    ['300.7', 301],
  ])('turns %s into %i, once finished', async (typed, expected) => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<NumberField label="Width" value={500} min={256} max={6000} onChange={onChange} />);
    await user.clear(screen.getByLabelText('Width'));
    await user.type(screen.getByLabelText('Width'), typed);
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onChange.mock.calls).toEqual([[expected]]);
  });

  it.each(['', 'abc', 'Infinity'])('puts the old number back after %j', async (typed) => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<NumberField label="Width" value={500} min={256} max={6000} onChange={onChange} />);
    const field = screen.getByLabelText<HTMLInputElement>('Width');
    await user.clear(field);
    if (typed) await user.type(field, typed);
    await user.tab();
    expect(onChange).not.toHaveBeenCalled();
    expect(field.value).toBe('500');
  });
});

describe('ColorField', () => {
  function setUp(start = '#000000') {
    const onChange = vi.fn<(color: string) => void>();
    function Example() {
      const [value, setValue] = useState(start);
      return (
        <ColorField
          label="Color"
          value={value}
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
        />
      );
    }
    renderInEnglish(<Example />);
    return {
      onChange,
      user: userEvent.setup(),
      code: screen.getByRole<HTMLInputElement>('textbox', { name: 'Color' }),
    };
  }

  it.each([
    ['ABCDEF', '#abcdef'],
    ['rgb(255, 0, 128)', '#ff0080'],
    ['hsl(120 100% 25%)', '#008000'],
  ])('reads %s, and writes it as %s once finished', async (pasted, expected) => {
    const { onChange, user, code } = setUp();
    await user.clear(code);
    await user.paste(pasted);
    expect(onChange).toHaveBeenLastCalledWith(expected);
    await user.tab();
    expect(code.value).toBe(expected);
  });

  it('marks what it cannot read, and goes back to the last color', async () => {
    const { onChange, user, code } = setUp();
    await user.clear(code);
    await user.paste('#12345');
    expect(code.getAttribute('aria-invalid')).toBe('true');
    expect(onChange).not.toHaveBeenCalled();
    await user.tab();
    expect(code.value).toBe('#000000');
  });

  it('is picked from by keyboard, and gives the focus back', async () => {
    const { onChange, user } = setUp('#ff0000');
    const swatch = screen.getByRole('button', { name: 'Pick: Color' });
    await user.click(swatch);
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}{ArrowDown}');
    // A tenth less saturated, then a hundredth darker.
    expect(onChange.mock.calls).toEqual([['#ff1919'], ['#fc1919']]);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(swatch);
  });
});

describe('TimeField', () => {
  it.each([
    ['9:30 pm', '21:30'],
    ['0715', '07:15'],
  ])('reads %s as %s', async (typed, expected) => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderInEnglish(<TimeField label="Time" value="08:00" onChange={onChange} />);
    await user.clear(screen.getByLabelText('Time'));
    await user.type(screen.getByLabelText('Time'), `${typed}{Enter}`);
    expect(onChange.mock.calls).toEqual([[expected]]);
  });

  it('puts the old time back after nonsense', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderInEnglish(<TimeField label="Time" value="08:00" onChange={onChange} />);
    const field = screen.getByLabelText<HTMLInputElement>('Time');
    const before = field.value;
    await user.clear(field);
    await user.type(field, 'soon{Enter}');
    expect(onChange).not.toHaveBeenCalled();
    expect(field.value).toBe(before);
  });
});

describe('Unfold', () => {
  it('fades out before it goes, and is gone at once for a screen reader', () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <Unfold show>
        <button>Inside</button>
      </Unfold>,
    );
    rerender(
      <Unfold show={false}>
        <button>Inside</button>
      </Unfold>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Inside')).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(MOTION_MS);
    });
    expect(screen.queryByText('Inside')).toBeNull();
    vi.useRealTimers();
  });
});

describe('TextField that submits on Enter', () => {
  it('leaves Shift+Enter and Japanese composition alone', () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <TextField label="Answer" value="a" onChange={vi.fn()} multiline submitOnEnter />
      </form>,
    );
    const field = screen.getByLabelText('Answer');
    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});
