'use client';

import Link from 'next/link';
import { useTranslations } from 'use-intl';
import { APPS, appUrl } from '@colosseum/core/apps';
import { AppIcon } from '@colosseum/ui/components/AppIcon';
import { Badge } from '@colosseum/ui/components/Badge';
import { ListRow } from '@colosseum/ui/components/ListRow';
import { Meander } from '@colosseum/ui/components/Meander';
import { Scroll } from '@colosseum/ui/components/Scroll';
import { ChevronIcon, ColumnIcon, ICONS, LaurelIcon } from '@colosseum/ui/icons/icons';
import { ArenaArt } from '@/hub/ArenaArt';
import styles from '@/hub/Hub.module.css';

const GITHUB_URL = 'https://github.com/Ithrykosyx';

export function Hub() {
  const t = useTranslations('hub');
  const tApps = useTranslations('apps');
  return (
    <>
      <header>
        <div className={styles.sky}>
          <ArenaArt />
        </div>
        <Meander />
        <div className={styles.heading}>
          <p className={styles.eyebrow}>{t('eyebrow')}</p>
          <h1>{t('title')}</h1>
          <p>{t('tagline')}</p>
        </div>
      </header>

      <main className={styles.main}>
        <section aria-labelledby="apps">
          <h2 id="apps">{t('apps')}</h2>
          <ul className={styles.apps}>
            {APPS.map((app) => {
              const face = (
                <>
                  <AppIcon app={app.id} size="100%" />
                  <span className={styles.name}>{tApps(`${app.id}.name`)}</span>
                  <span className={styles.tag}>{tApps(`${app.id}.tag`)}</span>
                </>
              );
              return (
                <li key={app.id}>
                  {app.status === 'live' ? (
                    <a href={appUrl(app)} className={styles.app}>
                      {face}
                    </a>
                  ) : (
                    <div className={styles.app} data-planned>
                      {face}
                      <Badge>{t('planned')}</Badge>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="workshop">
          <h2 id="workshop">{t('workshop')}</h2>
          <Link href="/components/" className={styles.card}>
            <ListRow
              icon={<ColumnIcon size={40} />}
              title={t('workshopTitle')}
              text={t('workshopText')}
              action={<ChevronIcon />}
            />
            <span className={styles.preview}>
              {Object.entries(ICONS).map(([name, Icon]) => (
                <Icon key={name} />
              ))}
            </span>
          </Link>
        </section>

        <section aria-label={t('disclaimer')}>
          <Scroll title={t('disclaimer')} heading="h2">
            <p className={styles.disclaimer}>{t('disclaimerText')}</p>
          </Scroll>
        </section>

        <section aria-labelledby="footprint">
          <h2 id="footprint">{t('footprint')}</h2>
          <a href={GITHUB_URL} rel="me" className={styles.card}>
            <ListRow
              icon={<LaurelIcon size={40} />}
              title={t('github')}
              text={t('githubText')}
              action={<ChevronIcon />}
            />
          </a>
        </section>
      </main>
    </>
  );
}
