import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { RemoveIcon } from '@colosseum/ui/icons/icons';
import { TRIVIA_ICONS } from '@colosseum/ui/icons/triviaIcons';
import { Crossroads } from '@/trivia/Crossroads';
import { Categories } from '@/trivia/Categories';
import { LENGTHS, LEVELS, TIMES, type Settings } from '@/trivia/rules';
import { Sigil } from '@/trivia/Sigil';
import type { SceneProps } from '@/trivia/TableTop';
import styles from '@/trivia/Trivia.module.css';

export function Lobby({ code, table, state, view }: SceneProps) {
  const t = useTranslations('trivia');
  const { host } = table;
  const { players, categories, settings, hostId } = view;
  const { length, level, seconds } = settings;
  const summary = t('summary', { length, level: t(`levels.${level}`), seconds });
  const hostName = players.find(({ id }) => id === hostId)?.name ?? '';
  return (
    <>
      <Invitation code={code} />
      <Card title={t('players')}>
        <ul className={styles.guests}>
          {players.map(({ id, name, sigil, gone }) => (
            <li key={id} data-gone={gone}>
              <Sigil of={sigil} />
              <span className={styles.name}>{name}</span>
              {id === state.me && <small>{t('itsYou')}</small>}
              {gone && <small>{t('away')}</small>}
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

/** The code to say aloud, and a link to send to those who are not in the room. */
function Invitation({ code }: { code: string }) {
  const t = useTranslations('trivia');
  const [isCopied, setCopied] = useState(false);
  const [first, last] = [code.slice(0, code.length / 2), code.slice(code.length / 2)];

  async function invite() {
    const url = `${location.origin}${location.pathname}#${code}`;
    try {
      if ('share' in navigator && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: t('invitation'), url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Closed without sending, or not allowed: the code is there to be read out.
    }
  }

  return (
    <section className={styles.invitation} aria-label={t('invitation')}>
      <Crossroads />
      <p>{t('code')}</p>
      <strong>
        {first} {last}
      </strong>
      <Button
        variant="quiet"
        icon={<TRIVIA_ICONS.invite size={20} />}
        onClick={() => void invite()}
      >
        {t(isCopied ? 'copied' : 'invite')}
      </Button>
    </section>
  );
}
