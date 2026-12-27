'use client';

import { useState } from 'react';
import { useTranslations } from 'use-intl';
import {
  AI_PROVIDERS,
  apiKeySchema,
  checkKey,
  maskKey,
  type AiProvider,
  type KeyCheck,
} from '@colosseum/core/ai';
import { saveAiCredentials, useAiCredentials } from '@colosseum/core/keyVault';
import styles from '@colosseum/ui/components/AiKeyForm.module.css';
import { Button } from '@colosseum/ui/components/Button';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';

interface Outcome {
  state: 'checking' | 'malformed' | 'blocked' | KeyCheck;
  provider: AiProvider;
}

export function AiKeyForm() {
  const t = useTranslations('ai');
  const { status, credentials: saved } = useAiCredentials();
  const [provider, setProvider] = useState<AiProvider>('anthropic');
  const [key, setKey] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function save() {
    const parsed = apiKeySchema.safeParse(key);
    if (!parsed.success) {
      setOutcome({ state: 'malformed', provider });
      return;
    }
    const credentials = { provider, key: parsed.data };
    setOutcome({ state: 'checking', provider });
    const result = await checkKey(credentials);
    if (result === 'valid') {
      if (!(await saveAiCredentials(credentials))) {
        setOutcome({ state: 'blocked', provider });
        return;
      }
      setKey('');
    }
    setOutcome({ state: result, provider });
  }

  async function remove() {
    const removed = await saveAiCredentials(null);
    setOutcome(removed ? null : { state: 'blocked', provider });
  }

  const checking = outcome?.state === 'checking';
  // Another tab may have removed the key since it was saved here.
  const outdated = outcome?.state === 'valid' && saved === null;
  const blocked = status === 'unavailable' && outcome === null;
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p>{t('hint')}</p>
      {saved && (
        <StatusMessage tone="info">
          {t('saved', { provider: t(saved.provider), masked: maskKey(saved.key) })}
        </StatusMessage>
      )}
      {blocked && <StatusMessage tone="danger">{t('blocked')}</StatusMessage>}
      <ChoiceGroup
        legend={t('provider')}
        options={AI_PROVIDERS.map((value) => ({ value, label: t(value) }))}
        value={provider}
        onChange={setProvider}
      />
      <TextField
        label={t('key')}
        type="password"
        hint={t('warning')}
        value={key}
        onChange={setKey}
      />
      {outcome && !outdated && (
        <StatusMessage tone={outcome.state === 'valid' ? 'success' : checking ? 'info' : 'danger'}>
          {t(outcome.state, { provider: t(outcome.provider) })}
        </StatusMessage>
      )}
      <div className={styles.actions}>
        <Button type="submit" disabled={checking || status === 'loading'}>
          {t('save')}
        </Button>
        {saved && (
          <Button variant="quiet" disabled={checking} onClick={() => void remove()}>
            {t('remove')}
          </Button>
        )}
      </div>
    </form>
  );
}
