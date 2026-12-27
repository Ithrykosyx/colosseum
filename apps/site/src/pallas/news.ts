import { useFormatter, useTranslations } from 'use-intl';
import { boardOf } from '@/pallas/engine/board';
import { patronOf, POINTS, type Game, type Hand, type News } from '@/pallas/engine/state';
import { GOODS, YIELD, type Land } from '@/pallas/engine/tiles';

/** Points for a player, what they were for, and where. */
export interface Gain {
  player: number;
  points: number;
  cause: Land | 'temple' | 'town' | 'city';
  /** An area, or the corner that was built on. */
  at: number | string;
}

export const gainsIn = (news: readonly News[]): Gain[] =>
  news.flatMap((each): Gain[] => {
    if (each.kind === 'closed' || each.kind === 'field') {
      const { players, land: cause, area: at, points } = each;
      const [player] = players;
      return player === undefined || points === 0 ? [] : [{ player, points, cause, at }];
    }
    if (each.kind === 'temple') {
      return [{ player: each.player, points: each.points, cause: 'temple', at: each.area }];
    }
    if (each.kind !== 'built' || each.at === null) return [];
    const { player, building: cause, at } = each;
    return cause === 'town' || cause === 'city'
      ? [{ player, points: POINTS[cause], cause, at }]
      : [];
  });

/** Two and twelve are the same number, so land with either shows both. */
export const numberName = (number: number) =>
  number === 2 || number === 12 ? '2·12' : String(number);

/** Hardly anything is certain, so rounding must not say that it is. */
export const oddsOf = (chance: number) => Math.min(Math.max(chance, 0.01), 0.99);

/** Goods in words, such as "2 wood and 1 gold". */
export function useGoods() {
  const t = useTranslations('pallas');
  const format = useFormatter();
  return (hand: Hand) =>
    format.list(
      GOODS.filter((good) => hand[good] > 0).map((good) =>
        t('someGoods', { count: hand[good], good: t(`goods.${good}`) }),
      ),
    );
}

/** What a player is called, which follows the language. Land without a player is the Grey's. */
export function useNames(game: Game) {
  const t = useTranslations('pallas');
  return (player: number | null) =>
    player === null ? t('grey') : t(`patrons.${patronOf(game, player)}`);
}

/** Puts what happened into words. */
export function useNews(game: Game) {
  const t = useTranslations('pallas');
  const format = useFormatter();
  const goods = useGoods();
  const name = useNames(game);
  const land = (region: number) => t(`lands.${boardOf(game.tiles).province(region).land}`);

  const say = (news: News): string => {
    switch (news.kind) {
      case 'rolled':
        return t('news.rolled', { name: name(news.player), number: news.dice[0] + news.dice[1] });
      case 'gained':
        return t('news.gained', { name: name(news.player), goods: goods(news.goods) });
      case 'laid':
        return t('news.laid', { name: name(news.player) });
      case 'drilled':
        return t('news.drilled', { name: name(news.player), count: news.count });
      case 'flooded':
        return t('news.flooded');
      case 'built':
        return t(`news.built.${news.building}`, { name: name(news.player) });
      case 'closed':
      case 'field': {
        const names = format.list(news.players.map(name));
        const values = { names, land: t(`lands.${news.land}`), points: news.points };
        return news.players.length > 1 ? t('news.shared', values) : t(`news.${news.kind}`, values);
      }
      case 'held': {
        const number = numberName(news.number);
        const held = t('news.held', {
          names: format.list(news.players.map(name)),
          land: t(`lands.${news.land}`),
          good: t(`goods.${YIELD[news.land]}`),
          number,
        });
        return news.coin ? `${held} ${t('news.coin', { number })}` : held;
      }
      case 'temple':
        return t('news.temple', {
          name: name(news.player),
          god: t(`gods.${news.god}.name`),
          points: news.points,
        });
      case 'traded':
        return t(news.victim === null ? 'news.exchanged' : 'news.traded', {
          name: name(news.player),
          other: name(news.victim),
          give: goods(news.give),
          get: goods(news.get),
        });
      case 'prayed':
        return t('news.prayed', {
          name: name(news.player),
          god: t(`gods.${news.god}.name`),
        });
      case 'levied':
        return t('news.levied', { name: name(news.player), count: news.count });
      case 'struck':
        return t('news.struck', {
          name: name(news.player),
          victim: name(news.victim),
          attack: news.totals[0],
          defence: news.totals[1],
        });
      case 'conquered':
        return t('news.conquered', {
          name: name(news.player),
          victim: name(news.victim),
          land: land(news.region),
        });
      case 'fallen':
        return t('news.fallen', { name: name(news.player) });
      case 'returned':
        return t('news.returned');
      case 'truce':
      case 'truceOver':
        return t(`news.${news.kind}`, { name: name(news.player), other: name(news.other) });
      case 'conceded':
        return t('news.conceded', {
          name: name(news.player),
          heirs: format.list(news.heirs.map(name)),
        });
    }
  };
  // Not every name begins with a capital, but every sentence does.
  return (news: News) => {
    const said = say(news);
    return said.charAt(0).toUpperCase() + said.slice(1);
  };
}
