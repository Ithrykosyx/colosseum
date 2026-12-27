import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslations } from 'use-intl';
import {
  LONGEST_COMMAND,
  NOT_IN_COMMANDS,
  obey,
  type Command,
  type Reply,
} from '@colosseum/core/commands';
import styles from '@colosseum/ui/components/Console.module.css';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { useLinger } from '@colosseum/ui/hooks/useLinger';
import { CloseIcon } from '@colosseum/ui/icons/icons';

interface ConsoleProps {
  commands: readonly Command[];
  onToggle?: (open: boolean) => void;
}
interface Line {
  id: number;
  typed: string;
  reply: Reply;
}

const KEPT_LINES = 50;

/** Keyboards disagree on where the tilde is, so either its place or its sign will do. */
const isTilde = ({ code, key }: globalThis.KeyboardEvent) =>
  code === 'Backquote' || key === '~' || key === '`';
const isWriting = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]');

/** Opened and closed with the tilde key, and mentioned nowhere. Takes only the commands it is given. */
export function Console({ commands, onToggle }: ConsoleProps) {
  const t = useTranslations('console');
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  /** How far back in `lines` the arrow keys have gone. */
  const [back, setBack] = useState(0);
  const { present, motion } = useLinger(open);
  const frame = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const before = useRef<Element | null>(null);

  function toggle(next: boolean) {
    if (next) before.current = document.activeElement;
    setOpen(next);
    setTyped('');
    setBack(0);
    onToggle?.(next);
    if (!next && before.current instanceof HTMLElement) before.current.focus();
  }

  const onKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (!isTilde(event) || event.ctrlKey || event.metaKey || event.altKey) return;
    const isInside = event.target instanceof Node && frame.current?.contains(event.target);
    if (!isInside && isWriting(event.target)) return;
    event.preventDefault();
    if (!event.repeat) toggle(!open);
  });
  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => onKey(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  function enter() {
    if (!typed) return;
    const line = { id: (lines.at(-1)?.id ?? 0) + 1, typed, reply: obey(commands, typed) };
    setLines([...lines, line].slice(-KEPT_LINES));
    setTyped('');
    setBack(0);
  }

  function onInputKey(event: KeyboardEvent) {
    const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (event.key === 'Enter') enter();
    if (event.key === 'Escape') toggle(false);
    if (!step) return;
    event.preventDefault();
    const next = Math.min(Math.max(back + step, 0), lines.length);
    setBack(next);
    setTyped(next === 0 ? '' : (lines.at(-next)?.typed ?? ''));
  }

  if (!present) return null;
  return (
    <section
      ref={frame}
      className={styles.console}
      role="dialog"
      aria-label={t('title')}
      {...motion}
    >
      <header>
        <span>{t('title')}</span>
        <IconButton label={t('close')} icon={<CloseIcon />} onClick={() => toggle(false)} />
      </header>
      <ol className={styles.log} role="log">
        {/* The newest is first here and last on screen, which keeps it in view. */}
        {[...lines].reverse().map(({ id, typed: said, reply }) => (
          <li key={id}>
            <code>{said}</code>
            <span data-reply={reply}>{t(reply)}</span>
          </li>
        ))}
      </ol>
      <div className={styles.prompt}>
        <input
          ref={input}
          aria-label={t('command')}
          value={typed}
          maxLength={LONGEST_COMMAND}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="go"
          spellCheck={false}
          onChange={(event) => setTyped(event.target.value.replace(NOT_IN_COMMANDS, ''))}
          onKeyDown={onInputKey}
        />
      </div>
    </section>
  );
}
