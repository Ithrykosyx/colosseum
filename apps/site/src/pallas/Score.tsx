import { useTranslations } from 'use-intl';
import { LaurelIcon } from '@colosseum/ui/icons/icons';
import { PIECE_ICONS, RULE_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { Crest } from '@/pallas/Crest';
import { hoplitesLeft } from '@/pallas/engine/peace';
import { total, type Game } from '@/pallas/engine/state';
import { heldBy, strengthOf, worthHeld } from '@/pallas/engine/war';
import type { Gain } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import { LandIcon } from '@/pallas/TileArt';
import { useTally } from '@/pallas/useTally';

/** Points while there is peace. When it ends the tablet turns over, and land is what counts. */
export function Score({ game, gains }: { game: Game; gains: readonly Gain[] }) {
  const t = useTranslations('pallas');
  const { war, outcome } = game;
  // A game that ended in peace was decided by points, so those stay up.
  const atWar = outcome?.reason === 'peace' ? null : war;
  const all = war?.zones.reduce((sum, { worth }) => sum + worth, 0) ?? 0;

  const rows = game.players.map(({ patron, score, hand, favors, armed }, player) => {
    const roads = Object.values(game.roads).filter((each) => each === player).length;
    return {
      player,
      patron,
      favors,
      value: atWar ? worthHeld(atWar, player) : score,
      facts: atWar
        ? [
            t('zonesHeld', { count: heldBy(atWar, player).length }),
            t('soldiers', { count: strengthOf(atWar, player) }),
            t('reserves', { count: atWar.reserves[player] ?? 0 }),
            t('points', { count: score }),
          ]
        : [
            t('cards', { count: total(hand) }),
            t('hoplitesLeft', { count: hoplitesLeft(game, player) }),
            t('roadsBuilt', { count: roads }),
            t('armedCount', { count: armed.length }),
          ],
    };
  });
  const most = Math.max(...rows.map(({ value }) => value), 1);

  return (
    <div key={atWar ? 'war' : 'peace'} className={styles.tablet}>
      {atWar && <p>{t('round', { round: atWar.round })}</p>}
      <p>{atWar ? t('scoreWar', { all }) : t('scorePeace')}</p>
      <ol className={styles.score}>
        {rows.map(({ player, patron, value, facts, favors }) => {
          const isAhead = value === most && value > 0;
          return (
            <li key={player} data-patron={patron} data-winner={outcome?.winner === player}>
              <Crest patron={patron} />
              <strong>
                {t(`patrons.${patron}`)}
                {isAhead && (
                  <span role="img" aria-label={t('ahead')}>
                    <LaurelIcon size={20} colored />
                  </span>
                )}
              </strong>
              <Tally
                value={value}
                all={atWar ? all : most}
                gains={atWar ? [] : gains.filter((gain) => gain.player === player)}
              />
              <small>{facts.join(' · ')}</small>
              {favors.length > 0 && (
                <small>
                  {t('favorsHeld', { gods: favors.map((god) => t(`gods.${god}.name`)).join(', ') })}
                </small>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Points that count up to what they are now, beside what they were given for. */
function Tally({ value, all, gains }: { value: number; all: number; gains: readonly Gain[] }) {
  const shown = useTally(value);
  const share = Math.min(Math.max(shown / all, 0), 1);
  return (
    <>
      <span className={styles.points} data-counting={shown !== value}>
        {gains.map(({ cause, at, points }) => (
          <small key={`${at} ${points} ${value}`}>
            <CauseIcon cause={cause} />+{points}
          </small>
        ))}
        {shown}
      </span>
      <span className={styles.bar}>
        <span style={{ transform: `scaleX(${share})` }} />
      </span>
    </>
  );
}

function CauseIcon({ cause }: Pick<Gain, 'cause'>) {
  if (cause === 'temple') return <RULE_ICONS.temple size={18} colored />;
  if (cause === 'town' || cause === 'city') {
    const Icon = PIECE_ICONS[cause];
    return <Icon size={18} colored />;
  }
  return <LandIcon land={cause} size={18} />;
}
