import { useEffect, useEffectEvent, useId, useState, type CSSProperties } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { TRIVIA_ICONS } from '@colosseum/ui/icons/triviaIcons';
import { LONGEST, mostFor, PACE, WAGER, type View } from '@/trivia/rules';
import type { SceneProps } from '@/trivia/TableTop';
import styles from '@/trivia/Trivia.module.css';

/** Must stay the same function between renders, or it would take the focus back every time. */
const focusWhenShown = (element: HTMLElement | null) => element?.focus({ preventScroll: true });

export function Heading({ view }: { view: View }) {
  const t = useTranslations('trivia');
  const { number, settings, question } = view;
  return (
    <p className={styles.eyebrow}>
      <span>{t('progress', { number, length: settings.length })}</span>
      <strong lang="en">{question?.category}</strong>
    </p>
  );
}

export function Asking({ table, state, view }: SceneProps) {
  const t = useTranslations('trivia');
  const { players, number, settings, answered, question, phase } = view;
  const own = players.find(({ id }) => id === state.me);
  const chips = own?.chips ?? 0;
  const most = mostFor(chips, view);
  const [text, setText] = useState('');
  const [wager, setWager] = useState(() => Math.min(PACE, most));
  /** Set at once, as it takes a moment for the host to say that the answer has arrived. */
  const [sent, setSent] = useState<{ text: string; wager: number } | null>(null);
  const isIn = sent !== null || answered.includes(state.me);

  function submit(said: string) {
    if (isIn || phase !== 'asking') return;
    const bet = said ? wager : WAGER.least;
    setSent({ text: said, wager: bet });
    table.act({ do: 'answer', number, text: said, wager: bet });
  }
  const waitingFor = players.filter(({ id, gone }) => !gone && !answered.includes(id));

  return (
    <section className={styles.tablet} aria-label={t('question')}>
      <Heading view={view} />
      {state.endsAt !== null && phase === 'asking' && (
        <Torch
          endsAt={state.endsAt}
          lasts={settings.seconds * 1000}
          onOut={() => submit(text.trim())}
        />
      )}
      <h2 lang="en" className={styles.question}>
        {question?.text}
      </h2>
      {isIn || phase === 'judging' ? (
        <>
          {sent && (
            <p className={styles.sent}>
              <span lang="en">{sent.text || t('passed')}</span>
              <span className={styles.bet}>
                <TRIVIA_ICONS.chip size={20} colored />
                {sent.wager}
              </span>
            </p>
          )}
          <StatusMessage tone="info">
            {phase === 'judging' || waitingFor.length === 0
              ? t('judging')
              : t('waitingFor', { names: waitingFor.map(({ name }) => name).join(', ') })}
          </StatusMessage>
        </>
      ) : (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim()) submit(text.trim());
          }}
        >
          <TextField
            inputRef={focusWhenShown}
            label={t('answer')}
            value={text}
            maxLength={LONGEST.answer}
            onChange={setText}
          />
          <Wager
            chips={chips}
            later={settings.length - number}
            most={most}
            value={wager}
            onChange={setWager}
          />
          <div className={styles.row}>
            <Button type="submit" disabled={!text.trim()}>
              {t('lockIn', { count: wager })}
            </Button>
            <Button variant="quiet" onClick={() => submit('')}>
              {t('pass', { count: WAGER.least })}
            </Button>
          </div>
        </form>
      )}
      {table.host && isIn && phase === 'asking' && waitingFor.length > 0 && (
        <div className={styles.row}>
          <Button variant="quiet" onClick={table.host.close}>
            {t('closeAnswers')}
          </Button>
        </div>
      )}
    </section>
  );
}

interface WagerProps {
  chips: number;
  /** How many questions come after this one. */
  later: number;
  most: number;
  value: number;
  onChange: (value: number) => void;
}

const BETS = Array.from({ length: WAGER.most }, (_, i) => i + WAGER.least);

/** One coin for each bet that can be made. */
function Wager({ chips, later, most, value, onChange }: WagerProps) {
  const t = useTranslations('trivia');
  const name = useId();
  return (
    <fieldset className={styles.wager}>
      <legend>
        {t('wager')}
        <small>{t('chipsLeft', { chips, later })}</small>
      </legend>
      <div>
        {BETS.map((bet) => (
          <label key={bet} className={styles.coin}>
            <input
              type="radio"
              name={name}
              checked={bet === value}
              disabled={bet > most}
              onChange={() => onChange(bet)}
            />
            <span>{bet}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Below this many seconds the torch is nearly out. */
const LOW = 10;

/** The time that is left, as a torch that burns down. */
function Torch({ endsAt, lasts, onOut }: { endsAt: number; lasts: number; onOut: () => void }) {
  const t = useTranslations('trivia');
  const [left, setLeft] = useState(lasts);
  const out = useEffectEvent(onOut);
  useEffect(() => {
    let isOut = false;
    const look = () => {
      const rest = Math.max(endsAt - Date.now(), 0);
      setLeft(rest);
      if (rest === 0 && !isOut) {
        isOut = true;
        out();
      }
    };
    look();
    const timer = setInterval(look, 250);
    return () => clearInterval(timer);
  }, [endsAt]);
  const seconds = Math.ceil(left / 1000);
  return (
    <div
      className={styles.torch}
      data-low={seconds <= LOW}
      style={{ '--left': `${Math.min(left / lasts, 1) * 100}%` } as CSSProperties}
    >
      <span className={styles.wood}>
        <span />
      </span>
      <span role="timer" aria-label={t('timeLeft', { seconds })}>
        {seconds}
      </span>
    </div>
  );
}
