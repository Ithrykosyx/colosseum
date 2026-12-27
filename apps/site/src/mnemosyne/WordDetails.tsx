import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { AiCredentials } from '@colosseum/core/ai';
import { speak } from '@colosseum/core/speech';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { HearIcon } from '@colosseum/ui/icons/icons';
import styles from '@/mnemosyne/Mnemosyne.module.css';
import type { Suggestion } from '@/mnemosyne/progress';

interface WordProps {
  word: Suggestion;
  credentials: AiCredentials | null;
}

export function Pronunciation({ word: { word, say, ipa }, credentials }: WordProps) {
  const t = useTranslations('mnemosyne');
  const [state, setState] = useState<'idle' | 'speaking' | 'silent'>('idle');

  async function hear() {
    setState('speaking');
    setState((await speak(word, credentials)) ? 'idle' : 'silent');
  }

  return (
    <div className={styles.pronunciation} lang="en">
      {say && <span>{say}</span>}
      {ipa && <span>/{ipa}/</span>}
      <IconButton
        variant="quiet"
        label={t('hear')}
        icon={<HearIcon />}
        disabled={state === 'speaking'}
        onClick={() => void hear()}
      />
      {state === 'silent' && (
        <small role="status" data-motion="shown">
          {t('noVoice')}
        </small>
      )}
    </div>
  );
}

export function Meanings({ meanings }: { meanings: readonly string[] }) {
  return (
    <ol lang="en" className={styles.meanings}>
      {meanings.map((meaning) => (
        <li key={meaning}>{meaning}</li>
      ))}
    </ol>
  );
}

/** Everything there is to know about a word, once it no longer has to be kept secret. */
export function WordDetails({ word, credentials }: WordProps) {
  return (
    <div className={styles.reveal} lang="en" data-motion="shown">
      <strong>{word.word}</strong>
      <Pronunciation word={word} credentials={credentials} />
      <Meanings meanings={word.meanings} />
      {word.example && <em>{word.example}</em>}
    </div>
  );
}
