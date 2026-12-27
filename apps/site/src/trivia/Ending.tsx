import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { NikeIcon } from '@colosseum/ui/icons/icons';
import { TRIVIA_ICONS } from '@colosseum/ui/icons/triviaIcons';
import { ranked } from '@/trivia/rules';
import { Sigil } from '@/trivia/Sigil';
import type { SceneProps } from '@/trivia/TableTop';
import styles from '@/trivia/Trivia.module.css';

export function Ending({ table, view }: SceneProps) {
  const t = useTranslations('trivia');
  const { host } = table;
  const places = ranked(view.players);
  const winners = places.filter(({ place }) => place === 1).map(({ name }) => name);
  return (
    <section className={styles.tablet} aria-label={t('results')} data-motion="shown">
      <div className={styles.triumph}>
        <NikeIcon size={64} />
        <h2 role="status">{t('winners', { count: winners.length, names: winners.join(', ') })}</h2>
      </div>
      <ol className={styles.places}>
        {places.map(({ id, name, sigil, score, place }) => (
          <li key={id} data-first={place === 1}>
            <span className={styles.place}>{place}</span>
            <Sigil of={sigil} />
            <span className={styles.name}>{name}</span>
            <strong>{score}</strong>
          </li>
        ))}
      </ol>
      {host ? (
        <>
          <Button variant="grand" icon={<TRIVIA_ICONS.play />} onClick={host.start}>
            {t('again')}
          </Button>
          <div className={styles.row}>
            <Button variant="quiet" onClick={host.toLobby}>
              {t('changeGame')}
            </Button>
          </div>
        </>
      ) : (
        <p className={styles.quiet}>
          {t('waitForStart', {
            name: view.players.find(({ id }) => id === view.hostId)?.name ?? '',
          })}
        </p>
      )}
    </section>
  );
}
