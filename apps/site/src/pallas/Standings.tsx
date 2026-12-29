import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { ScrollIcon } from '@colosseum/ui/components/Scroll';
import { useTip } from '@colosseum/ui/hooks/useTip';
import { CardsIcon, HopliteIcon, RULE_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { NikeIcon } from '@colosseum/ui/icons/icons';
import { Crest } from '@/pallas/Crest';
import { hoplitesLeft } from '@/pallas/engine/peace';
import { patronOf, total, type Game } from '@/pallas/engine/state';
import { turnsIn } from '@/pallas/engine/turns';
import { heldBy, strengthOf, truceOf } from '@/pallas/engine/war';
import { gainsIn, useNames } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import { seatOf } from '@/pallas/room/turns';
import type { Online } from '@/pallas/Table';

interface StandingsProps {
  game: Game;
  online: Online | undefined;
  /** There is little room, so all but the points comes only when it is asked for. */
  isNarrow: boolean;
}

/** How everyone is doing, at a glance. Only how many cards they hold is known, and not which. */
export function Standings({ game, online, isNarrow }: StandingsProps) {
  const t = useTranslations('pallas');
  const [isOpen, setOpen] = useState(false);
  return (
    <div className={styles.standings}>
      <ul aria-label={t('standings')} data-more={!isNarrow || isOpen}>
        {game.players.map((_, player) => (
          <Standing key={player} game={game} player={player} online={online} />
        ))}
        {game.war && (heldBy(game.war, null).length > 0 || game.war.grey !== 'here') && (
          <Standing game={game} player={null} />
        )}
      </ul>
      {isNarrow && (
        <button
          type="button"
          className={styles.cover}
          aria-label={t('standings')}
          aria-expanded={isOpen}
          onClick={() => setOpen(!isOpen)}
        />
      )}
    </div>
  );
}

/** A player, or in war the Grey. */
function Standing(props: { game: Game; player: number | null; online?: Online | undefined }) {
  const { game, player, online } = props;
  const t = useTranslations('pallas');
  const tRooms = useTranslations('rooms');
  const seat = online && player !== null ? seatOf(game, online.seats, player) : undefined;
  const isMe = seat !== undefined && seat.player === online?.me;
  const about = isMe
    ? [tRooms('itsYou')]
    : seat?.standIn
      ? [t('room.standsIn')]
      : seat?.gone
        ? [tRooms('away')]
        : [];
  const { score = 0, hand } = (player === null ? null : game.players[player]) ?? {};
  const nameOf = useNames(game);
  const name = nameOf(player);
  const { war } = game;
  const points = gainsIn(game.news)
    .filter((gain) => gain.player === player)
    .reduce((sum, gain) => sum + gain.points, 0);
  const goods = game.news.reduce(
    (sum, each) =>
      each.kind === 'gained' && each.player === player ? sum + total(each.goods) : sum,
    0,
  );
  const facts: FactProps[] = war
    ? [
        {
          Icon: RULE_ICONS.flag,
          count: heldBy(war, player).length,
          of: 'zonesHeld',
          more: 0,
        },
        { Icon: HopliteIcon, count: strengthOf(war, player), of: 'soldiers', more: 0 },
      ]
    : [
        { Icon: NikeIcon, count: score, of: 'points', more: points },
        { Icon: CardsIcon, count: hand ? total(hand) : 0, of: 'cards', more: goods },
        {
          Icon: HopliteIcon,
          count: player === null ? 0 : hoplitesLeft(game, player),
          of: 'hoplitesLeft',
          more: 0,
        },
      ];
  const [first, ...others] = facts;
  const truce = war && player !== null && truceOf(war, player);
  const partner = truce ? (truce.by === player ? truce.with : truce.by) : undefined;
  const peace =
    truce &&
    partner !== undefined &&
    t('truce.until', { other: nameOf(partner), by: nameOf(truce.by), round: truce.until });
  const known = facts.map(({ count, of }) => t(of, { count }));
  const { handlers, tip } = useTip(
    `${name}: ${[...about, ...known, ...(peace ? [peace] : [])].join(' · ')}`,
  );
  return (
    <li
      data-turn={player === null ? game.phase === 'raid' : turnsIn(game).includes(player)}
      data-gone={seat?.gone}
      {...handlers}
    >
      <span className={styles.unseen}>{[name, ...about].join(', ')}</span>
      <Crest patron={player === null ? 'grey' : patronOf(game, player)} size={16} />
      {first && <Fact {...first} />}
      <span className={styles.more}>
        {others.map((fact) => (
          <Fact key={fact.of} {...fact} />
        ))}
        {peace && (
          <span className={styles.truce}>
            <RULE_ICONS.truce size={18} colored />
            <Crest patron={patronOf(game, partner)} size={12} />
            <span className={styles.unseen}>{peace}</span>
          </span>
        )}
        {isMe && <small className={styles.me}>{tRooms('itsYou')}</small>}
        {seat?.gone && <small className={styles.me}>{tRooms('away')}</small>}
      </span>
      {tip}
    </li>
  );
}

interface FactProps {
  Icon: ScrollIcon;
  count: number;
  of: 'points' | 'cards' | 'hoplitesLeft' | 'zonesHeld' | 'soldiers';
  /** How many of them have just come. */
  more: number;
}
function Fact({ Icon, count, of, more }: FactProps) {
  const t = useTranslations('pallas');
  return (
    <span className={styles.fact}>
      <Icon size={18} colored />
      <span aria-hidden="true">{count}</span>
      <span className={styles.unseen}>{t(of, { count })}</span>
      {more > 0 && (
        <small key={count} className={styles.plus} aria-hidden="true">
          +{more}
        </small>
      )}
    </span>
  );
}
