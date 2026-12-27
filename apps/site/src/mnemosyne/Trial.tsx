import { useTranslations } from 'use-intl';
import type { AiCredentials } from '@colosseum/core/ai';
import { Button } from '@colosseum/ui/components/Button';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import styles from '@/mnemosyne/Mnemosyne.module.css';
import type { Question } from '@/mnemosyne/useQuiz';
import { Meanings, Pronunciation, WordDetails } from '@/mnemosyne/WordDetails';

interface TrialProps {
  question: Question;
  typed: string;
  credentials: AiCredentials | null;
  onType: (text: string) => void;
  onAnswer: () => void;
  onSettle: (won: boolean) => void;
  onNext: () => void;
}

/** Must stay the same function between renders, or it would take the focus back every time. */
const focusWhenShown = (element: HTMLElement | null) => element?.focus();

function Note({ question }: { question: Question }) {
  const t = useTranslations('mnemosyne');
  const { note, ask, tries, word } = question;
  if (question.phase === 'judging')
    return <StatusMessage tone="info">{t('judging')}</StatusMessage>;
  if (!note) return null;
  switch (note.kind) {
    case 'miss':
      return (
        <StatusMessage tone="danger">
          {t('miss', { left: note.left })}{' '}
          {ask === 'name'
            ? t('opening', { letters: word.word.slice(0, tries), count: word.word.length })
            : note.hint}
        </StatusMessage>
      );
    case 'compare':
      return <StatusMessage tone="info">{t(`compare.${note.reason}`)}</StatusMessage>;
    case 'won':
      return (
        <StatusMessage tone="success">
          {note.other ? t('wonOther', { given: note.other, word: word.word }) : t('won')}{' '}
          {note.rose && t('rose')}
        </StatusMessage>
      );
    case 'lost':
      return <StatusMessage tone="danger">{t('lost')}</StatusMessage>;
  }
}

export function Trial(props: TrialProps) {
  const { question, typed, credentials, onType, onAnswer, onSettle, onNext } = props;
  const t = useTranslations('mnemosyne');
  const { word, ask, phase, returning } = question;
  const answering = phase === 'asking' || phase === 'judging';
  return (
    <>
      <p className={styles.quiet}>
        {returning && t('returning')} {t(ask === 'define' ? 'askMeaning' : 'askWord')}
      </p>
      {/* The words being learned are English in every language of the interface. */}
      {ask === 'define' ? (
        <>
          <p lang="en" className={styles.word}>
            {word.word}
          </p>
          <Pronunciation word={word} credentials={credentials} />
        </>
      ) : (
        <Meanings meanings={word.meanings} />
      )}
      {answering && (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            onAnswer();
          }}
        >
          <TextField
            key={word.word}
            inputRef={focusWhenShown}
            multiline
            rows={ask === 'define' ? 3 : 1}
            submitOnEnter
            maxLength={300}
            label={t('answer')}
            hint={t(ask === 'define' ? 'answerMeaningHint' : 'answerWordHint')}
            value={typed}
            onChange={onType}
          />
          <div className={styles.row}>
            <Button type="submit" disabled={phase === 'judging'}>
              {t('submit')}
            </Button>
            <Button variant="quiet" disabled={phase === 'judging'} onClick={() => onSettle(false)}>
              {t('giveUp')}
            </Button>
          </div>
        </form>
      )}
      <Note question={question} />
      {!answering && (
        <>
          <WordDetails word={word} credentials={credentials} />
          {phase === 'comparing' ? (
            <>
              <p className={styles.quiet}>{t('yourAnswer', { answer: question.given })}</p>
              <div className={styles.row}>
                <Button ref={focusWhenShown} onClick={() => onSettle(true)}>
                  {t('matched')}
                </Button>
                <Button variant="quiet" onClick={() => onSettle(false)}>
                  {t('missed')}
                </Button>
              </div>
            </>
          ) : (
            <div className={styles.row}>
              <Button ref={focusWhenShown} onClick={onNext}>
                {t('next')}
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
