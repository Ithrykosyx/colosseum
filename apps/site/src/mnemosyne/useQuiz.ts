import { useRef, useState } from 'react';
import type { AiFailure } from '@colosseum/core/ai';
import { useAiCredentials } from '@colosseum/core/keyVault';
import { usePreferences } from '@colosseum/core/preferences';
import { findWords, isSpelled, judge, type Ask } from '@/mnemosyne/judge';
import {
  anyWord,
  FRESH,
  nextWord,
  progressStore,
  record,
  reseeded,
  unasked,
  type Mode,
} from '@/mnemosyne/progress';
import type { Word } from '@/mnemosyne/words';

const TRIES = 3;
/** Fetching while a few words remain means nobody waits for new ones. */
const FETCH_BELOW = 4;

export interface Question {
  word: Word;
  ask: Ask;
  returning: boolean;
  tries: number;
  /** The last answer, kept for the learner to compare. */
  given: string;
  phase: 'asking' | 'judging' | 'comparing' | 'won' | 'lost';
  note: Note | null;
}

export type Note =
  | { kind: 'miss'; left: number; hint: string }
  | { kind: 'compare'; reason: AiFailure | 'noKey' }
  /** `other` is the learner's own word, if it was not the one in mind. */
  | { kind: 'won'; rose: boolean; other: string }
  | { kind: 'lost' };

type Slot = Question | 'fetching' | 'empty';

const isUnanswered = ({ phase }: Question) => phase !== 'won' && phase !== 'lost';

export function useQuiz() {
  const progress = progressStore.useValue();
  const { status, credentials } = useAiCredentials();
  const { locale } = usePreferences();
  const [mode, setMode] = useState<Mode | null>(null);
  const [slots, setSlots] = useState<Partial<Record<Mode, Slot>>>({});
  const [kept, setKept] = useState(true);
  const last = useRef<string>(undefined);
  const fetching = useRef(new Map<Mode, Promise<boolean>>());

  const current = mode && slots[mode];
  const question = typeof current === 'object' ? current : null;

  const fill = (target: Mode, slot: Slot) =>
    setSlots((previous) => ({ ...previous, [target]: slot }));

  function gather(target: Mode): Promise<boolean> {
    if (!credentials) return Promise.resolve(false);
    const underway = fetching.current.get(target);
    if (underway) return underway;
    const fetch = findWords(credentials, target).finally(() => fetching.current.delete(target));
    fetching.current.set(target, fetch);
    return fetch;
  }

  /** The word just asked, and those waiting for an answer in other modes. */
  function avoided(target: Mode): string[] {
    const waiting = Object.entries(slots).flatMap(([other, slot]) =>
      other !== target && typeof slot === 'object' && isUnanswered(slot) ? slot.word.word : [],
    );
    return last.current === undefined ? waiting : [last.current, ...waiting];
  }

  async function advance(target: Mode) {
    const avoid = avoided(target);
    if (progressStore.get().salt === 0) {
      progressStore.set(reseeded(progressStore.get(), Math.random));
    }
    let choice = nextWord(progressStore.get(), target, avoid);
    if (!choice && credentials) {
      fill(target, 'fetching');
      await gather(target);
      choice = nextWord(progressStore.get(), target, avoid);
    }
    choice ??= anyWord(progressStore.get(), target, avoid);
    if (!choice) {
      fill(target, 'empty');
      return;
    }
    const either: Ask = Math.random() < 0.5 ? 'define' : 'name';
    fill(target, {
      ...choice,
      ask: target === 'open' ? either : target,
      tries: 0,
      given: '',
      phase: 'asking',
      note: null,
    });
    if (unasked(progressStore.get(), target).length < FETCH_BELOW) void gather(target);
  }

  function choose(target: Mode) {
    setMode(target);
    const slot = slots[target];
    // A word can be won in another mode while it waits in this one.
    const stale =
      typeof slot === 'object' && isUnanswered(slot) && progress.won.includes(slot.word.word);
    if (!slot || slot === 'empty' || stale) void advance(target);
  }

  function finish(target: Mode, asked: Question, won: boolean) {
    const before = progressStore.get();
    const after = record(before, asked.word, won, Math.random);
    setKept(progressStore.set(after));
    last.current = asked.word.word;
    const isOther = asked.ask === 'name' && !isSpelled(asked.given, asked.word.word);
    const note: Note = won
      ? { kind: 'won', rose: after.level > before.level, other: isOther ? asked.given : '' }
      : { kind: 'lost' };
    fill(target, { ...asked, phase: won ? 'won' : 'lost', note });
  }

  async function answer(text: string) {
    if (!mode || question?.phase !== 'asking' || !text) return;
    const asked = { ...question, given: text };
    if (asked.ask === 'name' && isSpelled(text, asked.word.word)) {
      finish(mode, asked, true);
      return;
    }

    let verdict = { correct: false, hint: '' };
    if (credentials) {
      fill(mode, { ...asked, phase: 'judging', note: null });
      const result = await judge(credentials, asked.ask, asked.word, text, locale);
      if (!result.ok) {
        fill(mode, {
          ...asked,
          phase: 'comparing',
          note: { kind: 'compare', reason: result.reason },
        });
        return;
      }
      verdict = result.value;
    } else if (asked.ask === 'define') {
      fill(mode, { ...asked, phase: 'comparing', note: { kind: 'compare', reason: 'noKey' } });
      return;
    }

    if (verdict.correct) {
      finish(mode, asked, true);
    } else if (asked.tries + 1 >= TRIES) {
      finish(mode, asked, false);
    } else {
      const tries = asked.tries + 1;
      const note: Note = { kind: 'miss', left: TRIES - tries, hint: verdict.hint };
      fill(mode, { ...asked, tries, note });
    }
  }

  return {
    mode,
    current,
    question,
    progress,
    kept,
    credentials,
    locale,
    keyKnown: status !== 'loading',
    choose,
    answer,
    next: () => mode && void advance(mode),
    /** Ends the question: by giving up, or by the learner's own comparison. */
    settle: (won: boolean) => mode && question && finish(mode, question, won),
    erase: () => {
      setKept(progressStore.set(reseeded(FRESH, Math.random)));
      last.current = undefined;
      setSlots({});
      setMode(null);
    },
  };
}
