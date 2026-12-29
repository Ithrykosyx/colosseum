import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
} from 'react';
import { useTranslations } from 'use-intl';
import { usePreferences } from '@colosseum/core/preferences';
import { Button } from '@colosseum/ui/components/Button';
import { Drawer } from '@colosseum/ui/components/Drawer';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { QuestionIcon } from '@colosseum/ui/icons/icons';
import { useLinger } from '@colosseum/ui/hooks/useLinger';
import { useMedia } from '@colosseum/ui/hooks/useMedia';
import { Bout } from '@/vulcan/bout';
import { setUp, type Challenge } from '@/vulcan/challenge';
import { loadPhysics } from '@/vulcan/engine/arena';
import { Exits } from '@/vulcan/Exits';
import { Forge } from '@/vulcan/Forge';
import { Gift } from '@/vulcan/Gift';
import { meet, strangers } from '@/vulcan/save';
import { Help } from '@/vulcan/Help';
import { Reticle } from '@/vulcan/Reticle';
import { Scoreboard } from '@/vulcan/Scoreboard';
import { newsOf } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { cyclopsOf } from '@/vulcan/engine/match';
import { Stage } from '@/vulcan/scene/stage';
import { Verdict } from '@/vulcan/Verdict';
import styles from '@/vulcan/Vulcan.module.css';

interface GameProps {
  challenge: Challenge;
  seed: number;
  /** Whether this is the first try, which starts with what is new about it. */
  isFresh: boolean;
  onAgain: () => void;
  onPlay: (challenge: Challenge) => void;
  onLeave: () => void;
}

export function Game(props: GameProps) {
  const { challenge, seed, onLeave } = props;
  const t = useTranslations('vulcan');
  const [bout, setBout] = useState<Bout | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let made: Bout | null = null;
    let left = false;
    loadPhysics().then(
      () => {
        if (left) return;
        made = new Bout(setUp(challenge, seed));
        setBout(made);
      },
      () => {
        if (!left) setFailed(true);
      },
    );
    return () => {
      left = true;
      made?.dispose();
    };
  }, [challenge, seed, attempt]);

  if (bout) return <Arena {...props} bout={bout} />;
  return (
    <main className={styles.waiting}>
      {failed ? (
        <>
          <StatusMessage tone="danger">{t('noPhysics')}</StatusMessage>
          <Button
            onClick={() => {
              setFailed(false);
              setAttempt(attempt + 1);
            }}
          >
            {t('retry')}
          </Button>
        </>
      ) : (
        <p role="status">{t('loading')}</p>
      )}
      <Button variant="quiet" onClick={onLeave}>
        {t('leave')}
      </Button>
    </main>
  );
}

const LESSONS = ['turn', 'aim', 'heat', 'gold', 'fire'] as const;
type Lesson = (typeof LESSONS)[number];

/** A press shorter than this starts something that a second press ends. */
const TAP_MS = 250;
/** Degrees and meters for each pixel dragged. */
const DRAG = { yaw: 0.32, height: 0.045 };
const KEYS: Record<string, { aim?: [number, number]; turn?: [number, number] }> = {
  ArrowLeft: { aim: [-1, 0] },
  ArrowRight: { aim: [1, 0] },
  ArrowUp: { aim: [0, 1] },
  ArrowDown: { aim: [0, -1] },
  KeyA: { turn: [-1, 0] },
  KeyD: { turn: [1, 0] },
  KeyW: { turn: [0, 1] },
  KeyS: { turn: [0, -1] },
};
const KEY_SPEED = { aim: 4, yaw: 75, height: 6 };

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest('button, a, input, select, [role="listbox"]');

function Arena(props: GameProps & { bout: Bout }) {
  const { challenge, bout, isFresh, onAgain, onPlay, onLeave } = props;
  const t = useTranslations('vulcan');
  const { theme } = usePreferences();
  const calm = useMedia('(prefers-reduced-motion: reduce)');
  const state = useSyncExternalStore(bout.subscribe, bout.snapshot, bout.snapshot);
  const { phase, match, weapon } = state;
  const [helping, setHelping] = useState(false);
  const [failure, setFailure] = useState<'noPicture' | 'stopped' | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(challenge.mode === 'lesson' ? 'turn' : null);

  const [spares] = useState(nth(match.left, 0).length);
  const [unmet] = useState(() => strangers(challenge, nth(match.left, 0)));
  const [news] = useState(() => (challenge.mode === 'campaign' ? newsOf(challenge.level) : []));
  const [greeting, setGreeting] = useState(isFresh && unmet.length + news.length > 0);
  // The rules would lie under it.
  const gift = useLinger(greeting && !helping);

  const canvas = useRef<HTMLCanvasElement>(null);
  const marks = useRef<HTMLDivElement>(null);
  const gauge = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const held = useRef(new Set<string>());
  const pressed = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragging = useRef<'aim' | 'turn' | null>(null);
  const turned = useRef(0);

  const { bot } = nth(match.players, match.turn);
  const isOwn = !bot && (phase === 'aiming' || phase === 'heating' || phase === 'pulling');
  const passing = useLinger(
    phase === 'passing' || (phase === 'opening' && match.players.length > 1),
  );
  const name = t(`players.${cyclopsOf(match, match.turn)}`);

  /** Goes on to the next thing to learn, once this one has been done. */
  const learn = (done: Lesson) => {
    if (lesson === done) setLesson(nth(LESSONS, LESSONS.indexOf(done) + 1));
  };

  const turn = (yaw: number, height: number) => {
    bout.turnView(yaw, height);
    turned.current += Math.abs(yaw);
    if (turned.current > 30) learn('turn');
  };

  const steer = useEffectEvent((seconds: number) => {
    for (const key of held.current) {
      const { aim, turn: way } = KEYS[key] ?? {};
      if (aim) {
        bout.nudge(aim[0] * KEY_SPEED.aim * seconds, aim[1] * KEY_SPEED.aim * seconds);
        learn('aim');
      }
      if (way) turn(way[0] * KEY_SPEED.yaw * seconds, way[1] * KEY_SPEED.height * seconds);
    }
  });

  const dismiss = () => {
    if (greeting) meet(unmet);
    setGreeting(false);
  };

  const press = () => {
    dismiss();
    if (phase === 'heating' || phase === 'pulling') {
      pressed.current = 0;
      bout.release();
      return;
    }
    pressed.current = performance.now();
    bout.begin();
  };
  const lift = () => {
    const isHeld = pressed.current && performance.now() - pressed.current > TAP_MS;
    pressed.current = 0;
    if (isHeld) bout.release();
  };

  const onKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.type === 'keyup') {
      held.current.delete(event.code);
      if (event.code === 'Space' && !isTyping(event.target)) lift();
      return;
    }
    if (isTyping(event.target) && (event.code === 'Space' || event.code === 'Enter')) return;
    if (KEYS[event.code]) {
      event.preventDefault();
      held.current.add(event.code);
    } else if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) press();
    }
  });

  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => onKey(event);
    const keys = held.current;
    const forget = () => keys.clear();
    window.addEventListener('keydown', listen);
    window.addEventListener('keyup', listen);
    window.addEventListener('blur', forget);
    return () => {
      window.removeEventListener('keydown', listen);
      window.removeEventListener('keyup', listen);
      window.removeEventListener('blur', forget);
    };
  }, []);

  const onFail = useEffectEvent(setFailure);
  const currentTheme = useEffectEvent(() => theme);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let made: Stage;
    try {
      made = new Stage(element, bout, calm);
    } catch (error) {
      console.error('The arena could not be drawn', error);
      onFail('noPicture');
      return;
    }
    stage.current = made;
    made.paint(currentTheme());
    const fit = () => made.resize(element.clientWidth, element.clientHeight);
    const watcher = new ResizeObserver(fit);
    watcher.observe(element);
    fit();

    let last = performance.now();
    let next = requestAnimationFrame(function draw(now) {
      const seconds = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      try {
        steer(seconds);
        made.frame(seconds, bout.advance(seconds));
      } catch (error) {
        console.error('The arena stopped', error);
        onFail('stopped');
        return;
      }
      bout.marks().forEach((at, index) => {
        const { x, y } = made.locate(at);
        const mark = marks.current?.children[index];
        if (mark instanceof HTMLElement) {
          mark.style.translate = `${x * element.clientWidth}px ${y * element.clientHeight}px`;
        }
      });
      gauge.current?.style.setProperty('--heat', String(bout.heat));
      gauge.current?.setAttribute('aria-valuenow', String(Math.round(bout.heat * 100)));
      next = requestAnimationFrame(draw);
    });
    return () => {
      cancelAnimationFrame(next);
      watcher.disconnect();
      made.dispose();
      stage.current = null;
    };
  }, [bout, calm]);

  useEffect(() => {
    stage.current?.paint(theme);
  }, [theme]);

  const onWheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    stage.current?.zoomBy(-event.deltaY * 0.03);
  });
  useEffect(() => {
    const element = canvas.current;
    const listen = (event: WheelEvent) => onWheel(event);
    // React listens passively, and the page must not scroll or zoom along.
    element?.addEventListener('wheel', listen, { passive: false });
    return () => element?.removeEventListener('wheel', listen);
  }, []);

  function sightAt(event: PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return stage.current?.sight(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
  }

  /** Aims at what is under the pointer, or beside the tower if there is nothing. */
  function aimAt(event: PointerEvent<HTMLCanvasElement>, isStart: boolean): boolean {
    const sight = sightAt(event);
    if (!sight || !stage.current) return false;
    const spot = bout.spot(sight.start, sight.toward);
    if (!spot && isStart) return false;
    bout.aimAt(spot ?? stage.current.abreast(sight));
    return true;
  }

  const onDown = (event: PointerEvent<HTMLCanvasElement>) => {
    dismiss();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size > 1) dragging.current = null;
    else dragging.current = event.button === 0 && aimAt(event, true) ? 'aim' : 'turn';
    if (dragging.current === 'aim') learn('aim');
  };
  const onMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const before = pointers.current.get(event.pointerId);
    if (!before) {
      const sight = sightAt(event);
      const isOver = sight && isOwn && bout.spot(sight.start, sight.toward);
      event.currentTarget.style.cursor = isOver ? 'crosshair' : 'grab';
      return;
    }
    const now = { x: event.clientX, y: event.clientY };
    if (pointers.current.size === 2) {
      for (const [id, other] of pointers.current) {
        if (id === event.pointerId) continue;
        const apart = (point: typeof now) => Math.hypot(point.x - other.x, point.y - other.y);
        stage.current?.zoomBy((apart(now) - apart(before)) * 0.08);
      }
    } else if (dragging.current === 'aim') aimAt(event, false);
    else if (dragging.current === 'turn') {
      event.currentTarget.style.cursor = 'grabbing';
      turn((before.x - now.x) * DRAG.yaw, (now.y - before.y) * DRAG.height);
    }
    pointers.current.set(event.pointerId, now);
  };
  const onUp = (event: PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(event.pointerId);
    dragging.current = null;
    event.currentTarget.style.cursor = '';
  };

  if (failure) {
    return (
      <main className={styles.waiting}>
        <StatusMessage tone="danger">{t(failure)}</StatusMessage>
        {failure === 'stopped' && <Button onClick={onAgain}>{t('again')}</Button>}
        <Button variant="quiet" onClick={onLeave}>
          {t('leave')}
        </Button>
      </main>
    );
  }

  const thrown = Math.max(...match.taken);
  if (lesson === 'heat' && thrown > 0) setLesson('gold');
  if (lesson === 'gold' && thrown > 1) setLesson('fire');

  return (
    <main className={styles.arena} aria-label={t('arena')}>
      <canvas
        ref={canvas}
        aria-label={t('arenaHelp')}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(event) => event.preventDefault()}
      />
      <div
        ref={marks}
        className={styles.marks}
        data-shown={(isOwn && !greeting) || (bot && phase === 'heating')}
        aria-hidden="true"
      >
        {Array.from({ length: weapon === 'arrows' ? 3 : 1 }, (_, index) => (
          <div key={index} data-beside={index > 0}>
            <Reticle key={weapon} weapon={weapon} />
          </div>
        ))}
      </div>

      <div className={styles.top}>
        <Scoreboard state={state} />
        <Exits challenge={challenge} onAgain={onAgain} onPlay={onPlay} onLeave={onLeave} />
      </div>

      {lesson && phase !== 'over' && (
        <p key={lesson} className={styles.step} role="status" data-motion="shown">
          {t(`steps.${lesson}`)}
        </p>
      )}
      {passing.present && (
        <div className={styles.banner} {...passing.motion}>
          <p>{t('turnOf', { name })}</p>
        </div>
      )}
      <p className={styles.unseen} role="status">
        {phase === 'thinking' ? t('thinking', { name }) : isOwn ? t('turnOf', { name }) : ''}
      </p>

      <Forge
        state={state}
        name={name}
        gauge={gauge}
        lastHeat={bout.lastHeat[match.turn] ?? null}
        onChoose={(each) => bout.choose(each)}
        onPress={press}
        onLift={lift}
      />
      {gift.present && (
        <Gift weapons={unmet} spares={spares} news={news} motion={gift.motion} onTake={dismiss} />
      )}
      <Drawer
        side="right"
        title={t('help')}
        icon={<QuestionIcon size={30} colored />}
        open={helping}
        onToggle={() => setHelping(!helping)}
      >
        <Help />
      </Drawer>
      {phase === 'over' && (
        <Verdict
          challenge={challenge}
          match={match}
          onAgain={onAgain}
          onPlay={onPlay}
          onLeave={onLeave}
        />
      )}
    </main>
  );
}
