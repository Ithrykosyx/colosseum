import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { MinusIcon, PlusIcon } from '@colosseum/ui/icons/icons';
import { GOOD_ICONS, RULE_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { Crest } from '@/pallas/Crest';
import { wouldAccept } from '@/pallas/engine/bot';
import { rateOf } from '@/pallas/engine/peace';
import {
  covers,
  EMPTY_HAND,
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

const MARKET = 'market';

interface TradeProps {
  game: Game;
  act: (...actions: Action[]) => void;
  onBack: () => void;
}

export function Trade({ game, act, onBack }: TradeProps) {
  const t = useTranslations('pallas');
  const nameOf = useNames(game);
  const goods = useGoods();
  const [partner, setPartner] = useState(MARKET);
  const [give, setGive] = useState(EMPTY_HAND);
  const [get, setGet] = useState(EMPTY_HAND);
  const [answer, setAnswer] = useState<'asking' | 'refused' | null>(null);
  const hand = game.players[game.turn]?.hand ?? EMPTY_HAND;
  const other = partner === MARKET ? null : Number(partner);
  const them = other === null ? undefined : game.players[other];

  const reset = () => {
    setGive(EMPTY_HAND);
    setGet(EMPTY_HAND);
    setAnswer(null);
  };
  const change = (set: (hand: Hand) => void) => (next: Hand) => {
    set(next);
    setAnswer(null);
  };
  function agree() {
    if (other !== null) act({ type: 'barter', with: other, give, get });
    reset();
  }
  function offer() {
    if (other === null || !them) return;
    if (!them.bot) setAnswer('asking');
    else if (wouldAccept(game, other, get, give)) agree();
    else setAnswer('refused');
  }

  return (
    <div className={styles.trade} data-motion="shown">
      <SelectField
        label={t('tradeWith')}
        value={partner}
        options={[
          { value: MARKET, label: t('market'), icon: <RULE_ICONS.market size={30} colored /> },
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
          setPartner(value);
          reset();
        }}
      />
      {them ? (
        <>
          <GoodsPicker legend={t('give')} value={give} most={hand} onChange={change(setGive)} />
          <GoodsPicker legend={t('get')} value={get} onChange={change(setGet)} />
          {answer === 'refused' && (
            <StatusMessage tone="info">{t('refused', { name: nameOf(other) })}</StatusMessage>
          )}
          {answer === 'asking' && (
            <p role="status">
              {t('asking', { name: nameOf(other), give: goods(get), get: goods(give) })}
            </p>
          )}
          <div className={styles.row}>
            {answer === 'asking' ? (
              <>
                <Button disabled={!covers(them.hand, get)} onClick={agree}>
                  {t('accept')}
                </Button>
                <Button variant="quiet" onClick={() => setAnswer('refused')}>
                  {t('refuse')}
                </Button>
              </>
            ) : (
              <Button disabled={total(give) === 0 || total(get) === 0} onClick={offer}>
                {t('offer')}
              </Button>
            )}
            <Button variant="quiet" onClick={onBack}>
              {t('back')}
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
        <Button
          disabled={give === get || hand[give] < rate(give)}
          onClick={() => act({ type: 'exchange', give, get })}
        >
          {t('exchange')}
        </Button>
        <Button variant="quiet" onClick={onBack}>
          {t('back')}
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
  const goods = useGoods();
  const [asker, asked] = [nameOf(game.turn), nameOf(offer.with)];
  return (
    <div className={styles.offer} data-motion="shown">
      <p role="status">
        {offer.type === 'truce'
          ? t('truce.ask', { name: asked, other: asker, turns: WAR.truce })
          : t('offerFrom', {
              name: asker,
              other: asked,
              give: goods(offer.give),
              get: goods(offer.get),
            })}
      </p>
      <div className={styles.row}>
        <Button onClick={() => onAnswer(true)}>{t('accept')}</Button>
        <Button variant="quiet" onClick={() => onAnswer(false)}>
          {t('refuse')}
        </Button>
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
          <div key={good}>
            <IconButton
              label={t('fewer', { good: name })}
              icon={<MinusIcon size={18} />}
              disabled={value[good] === 0}
              onClick={() => onChange({ ...value, [good]: value[good] - 1 })}
            />
            <span role="img" aria-label={`${name}: ${value[good]}`}>
              <Icon size={22} colored={value[good] > 0} />
              {value[good]}
            </span>
            <IconButton
              label={t('more', { good: name })}
              icon={<PlusIcon size={18} />}
              disabled={isFull}
              onClick={() => onChange({ ...value, [good]: value[good] + 1 })}
            />
          </div>
        );
      })}
    </fieldset>
  );
}
