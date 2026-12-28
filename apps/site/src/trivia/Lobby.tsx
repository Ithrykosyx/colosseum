import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { Invitation } from '@colosseum/ui/components/Invitation';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { RemoveIcon } from '@colosseum/ui/icons/icons';
import { TRIVIA_ICONS } from '@colosseum/ui/icons/triviaIcons';
import { roomUrl } from '@/rooms/address';
import { Crossroads } from '@/trivia/Crossroads';
import { Categories } from '@/trivia/Categories';
import { LENGTHS, LEVELS, TIMES, type Settings } from '@/trivia/rules';
import { Sigil } from '@/trivia/Sigil';
import type { SceneProps } from '@/trivia/TableTop';
import styles from '@/trivia/Trivia.module.css';

export function Lobby({ code, table, state, view }: SceneProps) {
  const t = useTranslations('trivia');
  const tRooms = useTranslations('rooms');
  const { host } = table;
  const { players, categories, settings, hostId } = view;
  const { length, level, seconds } = settings;
  const summary = t('summary', { length, level: t(`levels.${level}`), seconds });
  const hostName = players.find(({ id }) => id === hostId)?.name ?? '';
  return (
    <>
      <Invitation app="trivia" code={code} url={() => roomUrl(code)} art={<Crossroads />} />
      <Card title={t('players')}>
        <ul className={styles.guests}>
          {players.map(({ id, name, sigil, gone }) => (
            <li key={id} data-gone={gone}>
              <Sigil of={sigil} />
              <span className={styles.name}>{name}</span>
              {id === state.me && <small>{tRooms('itsYou')}</small>}
              {gone && <small>{tRooms('away')}</small>}
              {host && id !== state.me && (
                <IconButton
                  label={t('remove', { name })}
                  icon={<RemoveIcon size={18} />}
                  onClick={() => host.remove(id)}
                />
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card title={t('categories')}>
        <Categories
          chosen={categories}
          written={view.written}
          onAdd={(category) => table.act({ do: 'add', category })}
          onDrop={(category) => table.act({ do: 'drop', category })}
        />
      </Card>
      {host ? (
        <>
          <Disclosure title={summary}>
            <Options settings={settings} onChange={host.set} />
          </Disclosure>
          {categories.length === 0 && <StatusMessage tone="info">{t('noCategory')}</StatusMessage>}
          <Button
            variant="grand"
            icon={<TRIVIA_ICONS.play />}
            disabled={categories.length === 0}
            onClick={host.start}
          >
            {t('start')}
          </Button>
        </>
      ) : (
        <StatusMessage tone="info">
          {summary}. {t('waitForStart', { name: hostName })}
        </StatusMessage>
      )}
    </>
  );
}

function Options(props: { settings: Settings; onChange: (settings: Settings) => void }) {
  const { settings, onChange } = props;
  const t = useTranslations('trivia');
  return (
    <>
      <ChoiceGroup
        legend={t('length')}
        layout="columns"
        options={LENGTHS.map((each) => ({ value: `${each}`, label: `${each}` }))}
        value={`${settings.length}`}
        onChange={(value) => {
          const length = LENGTHS.find((each) => `${each}` === value);
          if (length) onChange({ ...settings, length });
        }}
      />
      <ChoiceGroup
        legend={t('level')}
        layout="columns"
        options={LEVELS.map((value) => ({ value, label: t(`levels.${value}`) }))}
        value={settings.level}
        onChange={(level) => onChange({ ...settings, level })}
      />
      <ChoiceGroup
        legend={t('time')}
        layout="columns"
        options={TIMES.map((each) => ({ value: `${each}`, label: t('seconds', { count: each }) }))}
        value={`${settings.seconds}`}
        onChange={(value) => {
          const seconds = TIMES.find((each) => `${each}` === value);
          if (seconds !== undefined) onChange({ ...settings, seconds });
        }}
      />
    </>
  );
}
