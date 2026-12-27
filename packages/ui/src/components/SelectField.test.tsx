import { useState } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'use-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '@colosseum/core/messages/en.json';
import { SelectField } from '@colosseum/ui/components/SelectField';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const toOptions = (labels: string[]) => labels.map((label) => ({ value: label, label }));
const GODS = toOptions(['Apollo', 'Ares', 'Artemis', 'Athena']);
const PLACES = toOptions([
  ...['Åland', 'Chad', 'Chile', 'Fiji', 'Finland', 'Ghana', 'Iceland', 'Kenya', 'Mali', 'Nauru'],
  ...['Norway', 'Peru', 'Samoa', 'Sweden', 'Tonga'],
]);

function setUp(props: Partial<Parameters<typeof SelectField<string>>[0]>, start: string | null) {
  const onChange = vi.fn();
  function Example() {
    const [value, setValue] = useState(start);
    return (
      <SelectField
        label="Pick"
        options={GODS}
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
        {...props}
      />
    );
  }
  render(
    <IntlProvider locale="en" messages={en} timeZone="UTC">
      <Example />
      <button type="button">Elsewhere</button>
    </IntlProvider>,
  );
  return { onChange, user: userEvent.setup(), field: screen.getByRole('combobox') };
}

const labels = () => screen.queryAllByRole('option').map((option) => option.textContent);

describe('a short list', () => {
  it('is chosen from with the arrow keys, and gives the focus back', async () => {
    const { onChange, user, field } = setUp({ options: GODS }, 'Ares');
    await user.tab();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('option', { selected: true }).textContent).toBe('Ares');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange.mock.calls).toEqual([['Artemis']]);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(field);
    expect(field.textContent).toBe('Artemis');
  });

  it('stops at both ends', async () => {
    const { onChange, user } = setUp({ options: GODS }, 'Apollo');
    await user.tab();
    await user.keyboard('{ArrowDown}{ArrowUp}{ArrowUp}{Enter}');
    await user.keyboard('{ArrowDown}{End}{ArrowDown}{Enter}');
    expect(onChange.mock.calls).toEqual([['Apollo'], ['Athena']]);
  });

  it('jumps to what is typed', async () => {
    const { onChange, user } = setUp({ options: GODS }, 'Apollo');
    await user.tab();
    await user.keyboard('{ArrowDown}art{Enter}');
    expect(onChange.mock.calls).toEqual([['Artemis']]);
  });

  it('changes nothing when dismissed by Escape or by leaving', async () => {
    const { onChange, user, field } = setUp({ options: GODS }, 'Ares');
    await user.click(field);
    await user.keyboard('{ArrowDown}{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.click(field);
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});

it('says what it is for until something is chosen', async () => {
  const { onChange, user, field } = setUp({ options: GODS, placeholder: 'Choose one' }, null);
  expect(field.textContent).toBe('Choose one');
  await user.click(field);
  expect(screen.queryByRole('option', { selected: true })).toBeNull();
  await user.keyboard('{Enter}');
  expect(onChange.mock.calls).toEqual([['Apollo']]);
  expect(field.textContent).toBe('Apollo');
});

it('is locked when there is only one option, and that is chosen', () => {
  const { field } = setUp({ options: GODS.slice(0, 1) }, 'Apollo');
  expect(field).toHaveProperty('disabled', true);
  expect(field.textContent).toBe('Apollo');
  cleanup();
  expect(setUp({ options: GODS.slice(0, 1) }, null).field).toHaveProperty('disabled', false);
});

describe('a long list', () => {
  it('is searched without needing accents', async () => {
    const { onChange, user, field } = setUp({ options: PLACES }, 'Peru');
    await user.click(field);
    await user.keyboard('ALAND');
    expect(labels()).toEqual(['Åland']);
    await user.keyboard('{Enter}');
    expect(onChange.mock.calls).toEqual([['Åland']]);
  });

  it('says when nothing matches, and then chooses nothing', async () => {
    const { onChange, user, field } = setUp({ options: PLACES }, 'Peru');
    await user.click(field);
    await user.keyboard('zzz{Enter}');
    expect(screen.getByRole('status').textContent).toBe('Nothing matches.');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('where it opens', () => {
  it.each([
    ['below when there is room', 100, 'false'],
    ['above when there is not', 700, 'true'],
  ])('is %s', async (_, top, above) => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, top, 300, 44),
    );
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(768);
    const { user, field } = setUp({ options: GODS }, 'Ares');
    await user.click(field);
    expect(screen.getByRole('listbox').parentElement?.dataset.above).toBe(above);
  });
});
