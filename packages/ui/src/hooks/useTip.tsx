import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useLinger } from '@colosseum/ui/hooks/useLinger';
import styles from '@colosseum/ui/hooks/useTip.module.css';

const GAP = 8;
/** Half of the widest tip, and a little room beside it. */
const HALF = 152;
/** Closer to a side of the window than this, the tip goes beside the control instead. */
const NEAR_SIDE = 130;
/** Closer to the bottom than this, it goes above. */
const NEAR_BOTTOM = 150;
/** Long enough that a pointer passing by shows nothing, and that help is not in the way. */
export const TIP_DELAY = { name: 300, help: 1000 };

interface TipOptions {
  /** For a control that is there only to explain something. */
  atOnce?: boolean;
  /** Selects the panel around the control that the tip goes above, to cover none of it. */
  clearOf?: string;
}

/**
 * Shows a control's name on hover and keyboard focus, and what it is for when one stays there.
 * Leave out the name if the control already shows it. A control that is there only to explain
 * something does so at once, and when it is pressed as well, for whoever cannot hover.
 */
export function useTip(name: ReactNode, help?: string, options: TipOptions = {}) {
  const { atOnce = false, clearOf } = options;
  const [shown, setShown] = useState<'name' | 'help' | null>(null);
  const [place, setPlace] = useState({ side: 'below', left: 0, top: 0 });
  const { present, motion } = useLinger(shown !== null);
  // Kept while it fades out, when nothing is shown any more.
  const [withHelp, setWithHelp] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  function stop() {
    for (const timer of timers.current.splice(0)) clearTimeout(timer);
  }
  useEffect(() => stop, []);

  // A finger that lifts leaves nothing, so the next press anywhere puts the tip away.
  useEffect(() => {
    if (!atOnce || !shown) return;
    const close = () => setShown(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [atOnce, shown]);

  function show(element: Element, what: 'name' | 'help') {
    const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
    const [middle, centre] = [top + height / 2, left + width / 2];
    const panel = clearOf && element.closest(clearOf);
    if (panel) {
      const within = Math.max(HALF, Math.min(window.innerWidth - HALF, centre));
      setPlace({ side: 'above', left: within, top: panel.getBoundingClientRect().top - GAP });
    } else if (centre < NEAR_SIDE) setPlace({ side: 'right', left: right + GAP, top: middle });
    else if (window.innerWidth - centre < NEAR_SIDE)
      setPlace({ side: 'left', left: left - GAP, top: middle });
    else if (window.innerHeight - bottom < NEAR_BOTTOM)
      setPlace({ side: 'above', left: centre, top: top - GAP });
    else setPlace({ side: 'below', left: centre, top: bottom + GAP });
    setWithHelp(what === 'help');
    setShown(what);
  }
  function wait(element: Element, nameDelay: number) {
    stop();
    const later = (what: 'name' | 'help', delay: number) =>
      timers.current.push(setTimeout(() => show(element, what), delay));
    if (name !== null && !atOnce) later('name', nameDelay);
    if (help) later('help', atOnce ? nameDelay : TIP_DELAY.help);
  }
  function hide() {
    stop();
    setShown(null);
  }

  return {
    handlers: {
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType === 'mouse') wait(event.currentTarget, TIP_DELAY.name);
      },
      onPointerLeave: hide,
      onPointerDown: hide,
      onFocus: (event: FocusEvent) => {
        if (event.currentTarget.matches(':focus-visible')) wait(event.currentTarget, 0);
      },
      onBlur: hide,
      ...(atOnce && {
        onClick: (event: MouseEvent) => {
          stop();
          show(event.currentTarget, 'help');
        },
      }),
      'aria-description': help,
    },
    tip:
      present &&
      createPortal(
        <span
          {...motion}
          aria-hidden="true"
          className={styles.tip}
          data-side={place.side}
          style={{ left: place.left, top: place.top }}
        >
          {name !== null && <strong>{name}</strong>}
          {withHelp && <span>{help}</span>}
        </span>,
        document.body,
      ),
  };
}
