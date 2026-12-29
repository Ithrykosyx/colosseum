import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { CODE_LENGTH, readCode } from '@colosseum/core/rooms';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import styles from '@colosseum/ui/components/RoomEntry.module.css';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { JoinIcon } from '@colosseum/ui/icons/icons';

/** For whoever was told the code of a room, and has no link to it. */
export function RoomEntry(props: { disabled?: boolean; onEnter: (code: string) => void }) {
  const { disabled = false, onEnter } = props;
  const t = useTranslations('rooms');
  const [typed, setTyped] = useState('');
  const [isBad, setBad] = useState(false);
  return (
    <Card title={t('join')}>
      <form
        className={styles.entry}
        onSubmit={(event) => {
          event.preventDefault();
          const code = readCode(typed);
          setBad(!code);
          if (code) onEnter(code);
        }}
      >
        <TextField
          label={t('code')}
          value={typed}
          // Room for the spaces that people type between the halves.
          maxLength={CODE_LENGTH + 4}
          onChange={(value) => {
            setTyped(value.toUpperCase());
            setBad(false);
          }}
        />
        <Button type="submit" icon={<JoinIcon size={22} />} disabled={disabled}>
          {t('enter')}
        </Button>
      </form>
      {isBad && <StatusMessage tone="danger">{t('badCode')}</StatusMessage>}
    </Card>
  );
}
