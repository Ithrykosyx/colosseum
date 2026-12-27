import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { saveFile } from '@colosseum/core/saveFile';
import { Button } from '@colosseum/ui/components/Button';
import { ConfirmButton } from '@colosseum/ui/components/ConfirmButton';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { mergeJournals, readBackup, toBackup } from '@/sophrosyne/backup';
import { EMPTY, type Journal } from '@/sophrosyne/journal';
import styles from '@/sophrosyne/Sophrosyne.module.css';

interface BackupPanelProps {
  journal: Journal;
  today: string;
  onChange: (change: (journal: Journal) => Journal) => void;
}

export function BackupPanel({ journal, today, onChange }: BackupPanelProps) {
  const t = useTranslations('sophrosyne');
  const input = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<'imported' | 'unreadable' | null>(null);

  async function restore(file: File) {
    const contents = await file.text().catch(() => '');
    const added = readBackup(contents, t('importedGoal'), today);
    if (added) onChange((latest) => mergeJournals(latest, added));
    setResult(added ? 'imported' : 'unreadable');
  }

  return (
    <Disclosure title={t('backup')}>
      <p className={styles.quiet}>{t('backupText')}</p>
      <div className={styles.row}>
        <Button
          variant="quiet"
          onClick={() =>
            saveFile(
              new Blob([toBackup(journal)], { type: 'application/json' }),
              `sophrosyne-${today}.json`,
            )
          }
        >
          {t('export')}
        </Button>
        <Button variant="quiet" onClick={() => input.current?.click()}>
          {t('import')}
        </Button>
        <input
          ref={input}
          hidden
          type="file"
          accept="application/json,.json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void restore(file);
          }}
        />
        <ConfirmButton
          label={t('erase')}
          question={t('eraseSure')}
          cancel={t('keep')}
          onConfirm={() => onChange(() => EMPTY)}
        />
      </div>
      {result && (
        <StatusMessage tone={result === 'imported' ? 'success' : 'danger'}>
          {t(result)}
        </StatusMessage>
      )}
    </Disclosure>
  );
}
