import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { useTranslations } from 'use-intl';
import { DieIcon, DiePips, GOD_ICONS, GOOD_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { Crest } from '@/pallas/Crest';
import { patronOf, type Game, type NewsOf } from '@/pallas/engine/state';
import { numberName } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import {
  FACES,
  flipCoin,
  FRAMES,
  THICK,
  throwDice,
  type Pose,
  type Throw,
} from '@/pallas/scene/dice';

/** How long they lie there before the game goes on. */
const REST = 600;
/** How long a coin is explained before it is flipped, and how long it lies there. */
const COIN = { wait: 500, rest: 1300 };
/** On a page y points down, so what the throw worked out is seen in a mirror. */
const MIRROR = new Matrix4().makeScale(1, -1, 1);
const ONE = new Vector3(1, 1, 1);
/** Which way each side of a thing faces, in the order they are drawn. */
const DIE_SIDES = FACES.map(({ normal }) => normal);
const COIN_SIDES = [new Vector3(0, 1, 0), new Vector3(0, -1, 0)];
const LIGHT = new Vector3(-0.35, 0.85, 0.4).normalize();
/** Turns the flat of an element to face each way. */
const FACING: Record<number, string> = {
  1: 'rotateX(90deg)',
  2: '',
  3: 'rotateY(90deg)',
  4: 'rotateY(-90deg)',
  5: 'rotateY(180deg)',
  6: 'rotateX(-90deg)',
};

/** Two dice, shaken and thrown over the map. What they show was decided by the rules. */
export function ThrownDice({
  values,
  caption,
  result,
  coin = null,
  onDone,
}: {
  values: readonly [number, number];
  /** Flipped once the dice lie still, and what comes of it. */
  coin?: { side: Side; result: ReactNode } | null;
  caption?: ReactNode;
  /** Shown once they lie still, if it is more than what they add up to. */
  result: ReactNode;
  onDone: () => void;
}) {
  const [thrown] = useState(() => throwDice(values, Math.random));
  const floor = useRef<HTMLDivElement>(null);
  const still = useThrow(thrown, floor, DIE_SIDES);
  const done = useEffectEvent(onDone);
  const hasCoin = coin !== null;

  // Dice that need a coin to settle them wait for it.
  useEffect(() => {
    if (!still || hasCoin) return;
    const timer = setTimeout(() => done(), REST);
    return () => clearTimeout(timer);
  }, [still, hasCoin]);

  return (
    <div className={styles.throw} aria-hidden="true" data-still={still}>
      {caption && <p className={styles.throwCaption}>{caption}</p>}
      <div className={styles.floor} ref={floor}>
        {values.map((_, index) => (
          <div key={index}>
            <div className={styles.shadow} />
            <Die />
          </div>
        ))}
      </div>
      {still && result && <p className={styles.throwResult}>{result}</p>}
      {still && coin && <Coin {...coin} onDone={onDone} />}
    </div>
  );
}

type Side = NonNullable<NewsOf<'held'>['coin']>;
/** A drachma, with Athena on one side and her owl on the other. */
function Coin({ side, result, onDone }: { side: Side; result: ReactNode; onDone: () => void }) {
  const t = useTranslations('pallas');
  const [thrown] = useState(() => flipCoin(side === 'heads', Math.random));
  const floor = useRef<HTMLDivElement>(null);
  const still = useThrow(thrown, floor, COIN_SIDES, COIN.wait);
  const done = useEffectEvent(onDone);

  useEffect(() => {
    if (!still) return;
    const timer = setTimeout(() => done(), COIN.rest);
    return () => clearTimeout(timer);
  }, [still]);

  return (
    <>
      <div className={`${styles.floor} ${styles.tossed}`} ref={floor}>
        <div>
          <div className={styles.shadow} />
          <span className={styles.coin}>
            <span style={{ transform: `rotateX(90deg) ${lifted(0.5)}` }}>
              <GOOD_ICONS.gold size={76} />
            </span>
            <span style={{ transform: `rotateX(-90deg) ${lifted(0.5)}` }}>
              <GOD_ICONS.athena size={64} />
            </span>
            {RIM.map((height) => (
              <span key={height} style={{ transform: `rotateX(90deg) ${lifted(height)}` }} />
            ))}
          </span>
        </div>
      </div>
      <div className={styles.toss}>
        <p>{t('coin.question')}</p>
        <strong data-still={still}>
          {t(`coin.${side}`)} → {result}
        </strong>
      </div>
    </>
  );
}
/** Discs between the two sides, which make it as thick as it is. */
const RIM = [-0.3, -0.1, 0.1, 0.3];
const lifted = (share: number) => `translateZ(calc(var(--size) * ${share * THICK}))`;

/** Draws a throw, frame by frame, and tells when it is over. */
function useThrow(
  { frames, faces }: Throw,
  floor: RefObject<HTMLDivElement | null>,
  sides: readonly Vector3[],
  wait = 0,
): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    let request = 0;
    let began = 0;
    const draw = (now: number) => {
      began ||= now + wait;
      const passed = Math.max(0, now - began) / 1000;
      const at = Math.min(Math.floor(passed * FRAMES), frames.length - 1);
      frames[at]?.forEach((pose, index) => {
        const [shadow, thing] = floor.current?.children[index]?.children ?? [];
        if (shadow instanceof HTMLElement && thing instanceof HTMLElement) {
          place(shadow, thing, pose, faces[index] ?? new Quaternion(), sides);
        }
      });
      if (at < frames.length - 1) request = requestAnimationFrame(draw);
      else setStill(true);
    };
    request = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(request);
  }, [frames, faces, floor, sides, wait]);
  return still;
}

/** Ready to be rolled: the same dice, fidgeting until somebody does. */
export function WaitingDice({ label, onRoll }: { label: string; onRoll: () => void }) {
  return (
    <button type="button" className={styles.waiting} onClick={onRoll} data-motion="shown">
      <span className={styles.cradle} aria-hidden="true">
        <Die />
        <Die />
      </span>
      <strong>{label}</strong>
    </button>
  );
}

function Die() {
  return (
    <span className={styles.die}>
      {FACES.map(({ value }) => (
        <span
          key={value}
          style={{ transform: `${FACING[value]} translateZ(calc(var(--size) / 2))` }}
        >
          <DiePips value={value} />
        </span>
      ))}
    </span>
  );
}

function place(
  shadow: HTMLElement,
  thing: HTMLElement,
  { at, turn }: Pose,
  faces: Quaternion,
  sides: readonly Vector3[],
): void {
  const edge = thing.offsetWidth;
  const whole = turn.clone().multiply(faces);
  const matrix = new Matrix4().compose(at.clone().multiplyScalar(edge), whole, ONE);
  matrix.premultiply(MIRROR).multiply(MIRROR);
  thing.style.transform = `matrix3d(${matrix.elements.map((each) => each.toFixed(4)).join()})`;
  sides.forEach((normal, index) => {
    const lit = Math.max(0, normal.clone().applyQuaternion(whole).dot(LIGHT));
    const face = thing.children[index];
    if (face instanceof HTMLElement) face.style.setProperty('--lit', lit.toFixed(2));
  });
  const high = Math.max(at.y - 0.5, 0);
  shadow.style.transform = `translate3d(${at.x * edge}px, 0, ${at.z * edge}px) rotateX(90deg) scale(${1.15 + high * 0.25})`;
  shadow.style.opacity = String(0.5 / (1 + high * 0.9));
}

/** What was rolled last and by whom, where everyone can see it. */
export function Rolled({ game, player }: { game: Game; player: number }) {
  const t = useTranslations('pallas');
  const { dice } = game;
  if (!dice) return null;
  const number = dice[0] + dice[1];
  return (
    <div className={styles.rolled} role="img" aria-label={t('rolled', { number })}>
      <Crest patron={patronOf(game, player)} size={16} />
      <strong>{numberName(number)}</strong>
      <span className={styles.dice}>
        <DieIcon value={dice[0]} size={38} />
        <DieIcon value={dice[1]} size={38} />
      </span>
    </div>
  );
}
