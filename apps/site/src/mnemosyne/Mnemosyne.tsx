'use client';

import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { AiKeyForm } from '@colosseum/ui/components/AiKeyForm';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Button } from '@colosseum/ui/components/Button';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { Finder } from '@/mnemosyne/Finder';
import { Ledger } from '@/mnemosyne/Ledger';
import styles from '@/mnemosyne/Mnemosyne.module.css';
import { MODES } from '@/mnemosyne/progress';
import { Trial } from '@/mnemosyne/Trial';
import { useQuiz } from '@/mnemosyne/useQuiz';

export function Mnemosyne() {
  const t = useTranslations('mnemosyne');
  const quiz = useQuiz();
  const { mode, current, question } = quiz;
  const [typed, setTyped] = useState('');
  /** Looking for a word is not a trial: it asks nothing and counts for nothing. */
  const [finding, setFinding] = useState(false);

  const waiting = current === 'fetching' || question?.phase === 'judging';
  return (
    <div className={styles.page}>
      <AppHeader app="mnemosyne" />
      <main className={styles.main}>
        <ChoiceGroup
          legend={t('mode')}
          layout="columns"
          disabled={waiting}
          options={[...MODES, 'find' as const].map((value) => ({
            value,
            label: t(`modes.${value}`),
            hint: t(`modeHints.${value}`),
          }))}
          value={finding ? 'find' : mode}
          onChange={(value) => {
            setTyped('');
            setFinding(value === 'find');
            if (value !== 'find') quiz.choose(value);
          }}
        />

        {finding ? (
          <Finder credentials={quiz.credentials} locale={quiz.locale} />
        ) : (
          <section className={styles.tablet} aria-label={t('question')}>
            {!mode && <p>{t('intro')}</p>}
            {current === 'fetching' && <StatusMessage tone="info">{t('fetching')}</StatusMessage>}
            {current === 'empty' && (
              <>
                <StatusMessage tone="info">
                  {t(quiz.credentials ? 'empty' : 'allWon')}
                </StatusMessage>
                <Button onClick={quiz.next}>{t('tryAgain')}</Button>
              </>
            )}
            {question && (
              <Trial
                question={question}
                typed={typed}
                credentials={quiz.credentials}
                onType={setTyped}
                onAnswer={() => void quiz.answer(typed.trim())}
                onSettle={(won) => quiz.settle(won)}
                onNext={() => {
                  setTyped('');
                  quiz.next();
                }}
              />
            )}
          </section>
        )}

        {!quiz.kept && <StatusMessage tone="danger">{t('notKept')}</StatusMessage>}
        {quiz.keyKnown && !quiz.credentials && (
          <Disclosure title={t('addKey')}>
            <p className={styles.quiet}>{t('addKeyText')}</p>
            <AiKeyForm />
          </Disclosure>
        )}
        <Ledger
          progress={quiz.progress}
          disabled={waiting}
          onErase={() => {
            setFinding(false);
            quiz.erase();
          }}
        />
      </main>
    </div>
  );
}
