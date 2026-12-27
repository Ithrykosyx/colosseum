import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useTranslations } from 'use-intl';
import styles from '@colosseum/ui/components/SelectField.module.css';
import { usePopup } from '@colosseum/ui/hooks/usePopup';
import { CheckIcon, ChevronIcon, LockIcon } from '@colosseum/ui/icons/icons';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}
interface SelectFieldProps<T extends string> {
  label: string;
  /** Null while nothing has been chosen. */
  value: T | null;
  /** Shown until something is. */
  placeholder?: string;
  options: readonly SelectOption<T>[];
  /** For a label that would only repeat what can be seen. It is still read aloud. */
  hideLabel?: boolean;
  onChange: (value: T) => void;
}

/** Lists longer than this can be searched. */
const SEARCHABLE = 14;
const PAGE = 8;
const TYPING_PAUSE = 700;

/** Lets "aland" find "Åland". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** For lists too long for a ChoiceGroup. */
export function SelectField<T extends string>(props: SelectFieldProps<T>) {
  const { label, value, placeholder, options, hideLabel, onChange } = props;
  const t = useTranslations('select');
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const search = useRef<HTMLInputElement>(null);
  const { open, present, popup, trigger, show, close, onBlur } = usePopup({
    needs: 220,
    tallest: 380,
  });
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<T | null>(value);

  const searchable = options.length > SEARCHABLE;
  /** One option that is already chosen leaves nothing to choose. */
  const locked = options.length === 1 && options[0]?.value === value;
  const chosen = options.find((option) => option.value === value);

  const wanted = plain(query.trim());
  const shown = options.filter((option) => plain(option.label).includes(wanted));
  const activeIndex = Math.max(
    shown.findIndex((option) => option.value === active),
    0,
  );
  const activeOption = shown[activeIndex];
  const optionId = (option: SelectOption<T>) => `${id}-${option.value}`;

  // Scrolls the list only: scrollIntoView would move the page as well.
  useLayoutEffect(() => {
    const element = list.current?.querySelector<HTMLElement>('[data-active="true"]');
    if (!open || !list.current || !element) return;
    const { scrollTop, clientHeight } = list.current;
    const top = element.offsetTop;
    const bottom = top + element.offsetHeight;
    if (top < scrollTop) list.current.scrollTop = top;
    else if (bottom > scrollTop + clientHeight) list.current.scrollTop = bottom - clientHeight;
  }, [open, activeIndex, query]);

  useEffect(() => {
    if (open) search.current?.focus();
  }, [open]);

  function openList() {
    setActive(value);
    setQuery('');
    show();
  }

  function choose(option: SelectOption<T> | undefined) {
    if (option) onChange(option.value);
    if (option) close();
  }

  function jumpTo(letter: string, time: number) {
    const { text, at } = typed.current;
    const next = (time - at > TYPING_PAUSE ? '' : text) + plain(letter);
    typed.current = { text: next, at: time };
    const found = shown.find((option) => plain(option.label).startsWith(next));
    if (found) setActive(found.value);
  }

  function onKeyDown(event: KeyboardEvent) {
    // While composing Japanese, these keys belong to the suggestion.
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const moves: Record<string, number> = {
      ArrowDown: activeIndex + 1,
      ArrowUp: activeIndex - 1,
      PageDown: activeIndex + PAGE,
      PageUp: activeIndex - PAGE,
      ...(searchable ? {} : { Home: 0, End: shown.length - 1 }),
    };
    const move = moves[event.key];
    if (!open) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      openList();
    } else if (move !== undefined) {
      const to = shown[Math.min(Math.max(move, 0), shown.length - 1)];
      if (to) setActive(to.value);
    } else if (event.key === 'Escape') {
      close();
    } else if (event.key === 'Enter' || (event.key === ' ' && !searchable)) {
      choose(activeOption);
    } else if (!searchable && event.key.length === 1) {
      jumpTo(event.key, event.timeStamp);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  const listId = open ? `${id}-list` : undefined;
  const activeId = open && activeOption ? optionId(activeOption) : undefined;
  const toOption = (option: SelectOption<T>) => (
    // Reached with the arrow keys from the field, which keeps the focus.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events
    <div
      key={option.value}
      id={optionId(option)}
      role="option"
      tabIndex={-1}
      aria-selected={option.value === value}
      data-active={option === activeOption}
      className={styles.option}
      onMouseMove={() => setActive(option.value)}
      onClick={() => choose(option)}
    >
      {option.icon}
      <span className={styles.text}>{option.label}</span>
      {option.value === value && <CheckIcon size={18} />}
    </div>
  );

  return (
    // Only notices the focus leaving; nothing here is clicked or typed at.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className={styles.field} onBlur={onBlur}>
      <label id={`${id}-label`} htmlFor={id} data-hidden={hideLabel}>
        {label}
      </label>
      <div className={styles.anchor}>
        <button
          ref={trigger}
          id={id}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          disabled={locked}
          aria-labelledby={`${id}-label`}
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeId}
          className={styles.trigger}
          onClick={() => (open ? close() : openList())}
          onKeyDown={onKeyDown}
        >
          {chosen?.icon}
          <span className={chosen ? styles.text : `${styles.text} ${styles.empty}`}>
            {chosen?.label ?? placeholder}
          </span>
          {locked ? <LockIcon size={18} /> : <ChevronIcon size={18} />}
        </button>
        {present && (
          <div {...popup}>
            {searchable && (
              <input
                ref={search}
                className={styles.search}
                role="combobox"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-label={t('search')}
                aria-expanded={open}
                aria-controls={listId}
                aria-activedescendant={activeId}
                placeholder={t('search')}
                autoComplete="off"
                spellCheck={false}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onKeyDown}
              />
            )}
            <div
              ref={list}
              id={`${id}-list`}
              role="listbox"
              tabIndex={-1}
              aria-labelledby={`${id}-label`}
              className={styles.list}
              onMouseDown={(event) => event.preventDefault()}
            >
              {shown.map(toOption)}
            </div>
            {shown.length === 0 && (
              <p className={styles.none} role="status">
                {t('none')}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
