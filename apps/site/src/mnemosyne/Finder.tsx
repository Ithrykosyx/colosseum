import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { AiCredentials } from '@colosseum/core/ai';
import type { Locale } from '@colosseum/core/preferenceOptions';
import { Button } from '@colosseum/ui/components/Button';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { findByMeaning, searchWords } from '@/mnemosyne/judge';
import styles from '@/mnemosyne/Mnemosyne.module.css';
import type { Suggestion } from '@/mnemosyne/progress';
import { WordDetails } from '@/mnemosyne/WordDetails';

interface FinderProps {
  credentials: AiCredentials | null;
  locale: Locale;
}

/** From a meaning someone has in mind to the words for it. */
export function Finder({ credentials, locale }: FinderProps) {
  const t = useTranslations('mnemosyne');
  const [text, setText] = useState('');
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<{ words: Suggestion[]; isLocal: boolean } | null>(null);

  async function find() {
    const description = text.trim();
    if (!description || searching) return;
    setResult(null);
    setSearching(true);
    const answer = credentials ? await findByMeaning(credentials, description, locale) : null;
    setSearching(false);
    setResult(
      answer?.ok
        ? { words: answer.value, isLocal: false }
        : { words: searchWords(description), isLocal: true },
    );
  }

  return (
    <section className={styles.tablet} aria-label={t('modes.find')}>
      <p className={styles.quiet}>{t('findIntro')}</p>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          void find();
        }}
      >
        <TextField
          multiline
          rows={2}
          submitOnEnter
          maxLength={300}
          label={t('describe')}
          placeholder={t('describeExample')}
          value={text}
          onChange={setText}
        />
        <div className={styles.row}>
          <Button type="submit" disabled={searching}>
            {t('find')}
          </Button>
        </div>
      </form>
      {searching && <StatusMessage tone="info">{t('searching')}</StatusMessage>}
      {result?.isLocal && (
        <StatusMessage tone="info">{t(credentials ? 'findFailed' : 'findLocal')}</StatusMessage>
      )}
      {result?.words.length === 0 && (
        <StatusMessage tone="danger">{t('nothingFound')}</StatusMessage>
      )}
      {result?.words.map((word) => (
        <WordDetails key={word.word} word={word} credentials={credentials} />
      ))}
    </section>
  );
}
