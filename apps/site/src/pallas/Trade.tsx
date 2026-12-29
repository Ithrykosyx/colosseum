import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { CheckIcon, CloseIcon, MinusIcon, PlusIcon } from '@colosseum/ui/icons/icons';
import { GOOD_ICONS, RULE_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { Crest } from '@/pallas/Crest';
import { wouldAccept } from '@/pallas/engine/bot';
import { canDeal, rateOf, wasAsked } from '@/pallas/engine/peace';
import {
  covers,
  EMPTY_HAND,
  patronOf,
  total,
  type Action,
  type ActionOf,
  type Game,
  type Hand,
} from '@/pallas/engine/state';
import { GOODS, type Good } from '@/pallas/engine/tiles';
import { WAR } from '@/pallas/engine/war';
import { useGoods, useNames } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import type { Asking } from '@/pallas/usePeace';

const MARKET = 'market';

interface TradeProps {
  game: Game;
  act: (...actions: Action[]) => void;
  asking?: Asking | undefined;
  onBack: () => void;
}

const capped = (goods: Hand, most: Hand): Hand =>
  GOODS.reduce<Hand>(
    (all, good) => ({ ...all, [good]: Math.min(goods[good], most[good]) }),
    EMPTY_HAND,
  );

export function Trade({ game, act, asking, onBack }: TradeProps) {
  const t = useTranslations('pallas');
  const nameOf = useNames(game);
  const [partner, setPartner] = useState(MARKET);
  const [offered, setOffered] = useState(EMPTY_HAND);
  const [get, setGet] = useState(EMPTY_HAND);
  const [answer, setAnswer] = useState<'asking' | 'refused' | null>(null);
  const hand = game.players[game.turn]?.hand ?? EMPTY_HAND;
  // An exchange at the market may have taken some of what was to be offered.
  const give = capped(offered, hand);
  const other = partner === MARKET ? null : Number(partner);
  const them = other === null ? undefined : game.players[other];

  const deal = other === null ? null : { with: other, give, get };
  const isAsked = deal !== null && wasAsked(game, deal);

  const reset = () => {
    setOffered(EMPTY_HAND);
    setGet(EMPTY_HAND);
    setAnswer(null);
  };
  const change = (set: (hand: Hand) => void) => (next: Hand) => {
    set(next);
    setAnswer(null);
  };
  function agree() {
    if (deal) act({ type: 'barter', ...deal });
    reset();
  }
  function refuse() {
    if (deal) act({ type: 'refuse', ...deal });
    setAnswer('refused');
  }
  async function propose() {
    if (!deal || !them) return;
    if (asking?.isComputer(deal.with) ?? them.bot) {
      if (wouldAccept(game, deal.with, get, give)) agree();
      else refuse();
      return;
    }
    setAnswer('asking');
    if (!asking) return;
    const isAgreed = await asking.ask({ type: 'barter', ...deal });
    // What they agreed to, or not, has been played by then.
    if (isAgreed) reset();
    else setAnswer(isAgreed === null ? null : 'refused');
  }

  if (deal && answer === 'asking' && asking) {
    return (
      <Waiting
        game={game}
        on={deal.with}
        onCancel={() => {
          asking.withdraw();
          setAnswer(null);
        }}
      />
    );
  }
  if (deal && answer === 'asking') {
    return (
      <Offer
        game={game}
        offer={{ type: 'barter', ...deal }}
        onAnswer={(isAgreed) => (isAgreed ? agree() : refuse())}
      />
    );
  }
  return (
    <div className={styles.trade} data-motion="shown" data-players={canDeal(game) || undefined}>
      {canDeal(game) && (
        <SelectField
          label={t('tradeWith')}
          value={partner}
          options={[
            { value: MARKET, label: t('market'), icon: <RULE_ICONS.market size={28} colored /> },
            ...game.players.flatMap(({ patron }, player) =>
              player === game.turn
                ? []
                : [
                    {
                      value: String(player),
                      label: nameOf(player),
                      icon: <Crest patron={patron} size={16} />,
                    },
                  ],
            ),
          ]}
          onChange={(value) => {
            // What was put together stays, to be proposed to someone else.
            setPartner(value);
            setAnswer(null);
          }}
        />
      )}
      {them ? (
        <>
          <GoodsPicker legend={t('give')} value={give} most={hand} onChange={change(setOffered)} />
          <GoodsPicker legend={t('get')} value={get} onChange={change(setGet)} />
          {answer === 'refused' && (
            <StatusMessage tone="info">{t('refused', { name: nameOf(other) })}</StatusMessage>
          )}
          {answer === null && isAsked && (
            <StatusMessage tone="info">{t('alreadyAsked', { name: nameOf(other) })}</StatusMessage>
          )}
          <div className={styles.row}>
            <Button variant="quiet" icon={<CloseIcon size={20} />} onClick={onBack}>
              {t('cancel')}
            </Button>
            <Button
              icon={<RULE_ICONS.propose size={22} colored />}
              disabled={total(give) === 0 || total(get) === 0 || isAsked}
              onClick={() => void propose()}
            >
              {t('propose')}
            </Button>
          </div>
        </>
      ) : (
        <Market game={game} act={act} onBack={onBack} />
      )}
    </div>
  );
}

/** The best deal there is to begin with: the lowest rate, and of those what there is most of. */
function firstDeal(game: Game, hand: Hand): { give: Good; get: Good } {
  const rate = (good: Good) => rateOf(game, game.turn, good);
  const canGive = (good: Good) => hand[good] >= rate(good);
  const [give = 'wood'] = GOODS.toSorted(
    (a, b) => Number(canGive(b)) - Number(canGive(a)) || rate(a) - rate(b) || hand[b] - hand[a],
  );
  const [get = 'stone'] = GOODS.filter((good) => good !== give).sort((a, b) => hand[a] - hand[b]);
  return { give, get };
}

function Market({ game, act, onBack }: TradeProps) {
  const t = useTranslations('pallas');
  const hand = game.players[game.turn]?.hand ?? EMPTY_HAND;
  const [first] = useState(() => firstDeal(game, hand));
  const [give, setGive] = useState<Good>(first.give);
  const [get, setGet] = useState<Good>(first.get);
  const rate = (good: Good) => rateOf(game, game.turn, good);
  const name = (good: Good) => t(`goodNames.${good}`);
  const options = (label: (good: Good) => string) =>
    GOODS.map((value) => {
      const Icon = GOOD_ICONS[value];
      return { value, label: label(value), icon: <Icon size={24} colored /> };
    });
  return (
    <>
      <SelectField
        label={t('give')}
        value={give}
        options={options((good) => t('rate', { rate: rate(good), good: name(good) }))}
        onChange={setGive}
      />
      <SelectField label={t('get')} value={get} options={options(name)} onChange={setGet} />
      <div className={styles.row}>
        <Button variant="quiet" icon={<CloseIcon size={20} />} onClick={onBack}>
          {t('cancel')}
        </Button>
        <Button
          icon={<RULE_ICONS.scales size={22} colored />}
          disabled={give === get || hand[give] < rate(give)}
          onClick={() => act({ type: 'exchange', give, get })}
        >
          {t('exchange')}
        </Button>
      </div>
    </>
  );
}

/** A player would like goods or a truce, and has asked for it. */
export function Offer({
  game,
  offer,
  onAnswer,
}: {
  game: Game;
  offer: ActionOf<'barter' | 'truce'>;
  onAnswer: (isAgreed: boolean) => void;
}) {
  const t = useTranslations('pallas');
  const nameOf = useNames(game);
  const [asker, asked] = [nameOf(game.turn), nameOf(offer.with)];
  const isTrade = offer.type === 'barter';
  const hand = game.players[offer.with]?.hand ?? EMPTY_HAND;
  return (
    <div className={styles.offer} data-motion="shown">
      <p role="status">
        <Crest patron={patronOf(game, game.turn)} size={20} />
        {isTrade
          ? t('offerFrom', { name: asker, other: asked })
          : t('truce.ask', { name: asked, other: asker, turns: WAR.truce })}
      </p>
      {isTrade && (
        <div className={styles.deal}>
          <Goods title={t('youReceive')} goods={offer.give} kind="in" />
          <RULE_ICONS.scales size={30} colored />
          <Goods title={t('youProvide')} goods={offer.get} kind="out" />
        </div>
      )}
      <div className={styles.row}>
        <Button variant="quiet" icon={<CloseIcon size={20} />} onClick={() => onAnswer(false)}>
          {t('refuse')}
        </Button>
        <Button
          icon={<CheckIcon size={22} />}
          disabled={isTrade && !covers(hand, offer.get)}
          onClick={() => onAnswer(true)}
        >
          {t('accept')}
        </Button>
      </div>
    </div>
  );
}

/** Someone on another device is making up their mind. */
export function Waiting(props: { game: Game; on: number; onCancel: () => void }) {
  const { game, on, onCancel } = props;
  const t = useTranslations('pallas');
  const nameOf = useNames(game);
  return (
    <div className={styles.offer} data-motion="shown">
      <p role="status">
        <Crest patron={patronOf(game, on)} size={20} />
        {t('room.asked', { name: nameOf(on) })}
      </p>
      <Button variant="quiet" icon={<CloseIcon size={20} />} onClick={onCancel}>
        {t('cancel')}
      </Button>
    </div>
  );
}

/** One side of a deal, as a card for each good. */
function Goods({ title, goods, kind }: { title: string; goods: Hand; kind: 'in' | 'out' }) {
  const inWords = useGoods();
  return (
    <div className={styles.goods} data-kind={kind}>
      <strong>
        <span aria-hidden="true">{kind === 'in' ? '+' : '−'}</span>
        {title}
      </strong>
      <div role="img" aria-label={`${title}: ${inWords(goods)}`}>
        {GOODS.filter((good) => goods[good] > 0).map((good) => {
          const Icon = GOOD_ICONS[good];
          return (
            <span key={good}>
              <Icon size={34} colored />
              <strong>{goods[good]}</strong>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Of all goods together, on one side of a trade. */
const MOST_GOODS = 20;
interface GoodsPickerProps {
  legend: string;
  value: Hand;
  /** At most this many of each. */
  most?: Hand;
  onChange: (value: Hand) => void;
}
function GoodsPicker({ legend, value, most, onChange }: GoodsPickerProps) {
  const t = useTranslations('pallas');
  return (
    <fieldset className={styles.picker}>
      <legend>{legend}</legend>
      {GOODS.map((good) => {
        const Icon = GOOD_ICONS[good];
        const isFull = total(value) >= MOST_GOODS || (most && value[good] >= most[good]);
        const name = t(`goods.${good}`);
        return (
          <div key={good} data-chosen={value[good] > 0}>
            <span role="img" aria-label={`${name}: ${value[good]}`}>
              <Icon size={26} colored={value[good] > 0} />
              <strong>{value[good]}</strong>
            </span>
            <IconButton
              variant="round"
              label={t('fewer', { good: name })}
              icon={<MinusIcon size={16} />}
              disabled={value[good] === 0}
              onClick={() => onChange({ ...value, [good]: value[good] - 1 })}
            />
            <IconButton
              variant="round"
              label={t('more', { good: name })}
              icon={<PlusIcon size={16} />}
              disabled={isFull}
              onClick={() => onChange({ ...value, [good]: value[good] + 1 })}
            />
          </div>
        );
      })}
    </fieldset>
  );
}
