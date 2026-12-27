import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useLinger } from '@colosseum/ui/hooks/useLinger';
import styles from '@colosseum/ui/hooks/useTip.module.css';

const GAP = 8;
/** Closer to a side of the window than this, the tip goes beside the control instead. */
const NEAR_SIDE = 130;
/** Closer to the bottom than this, it goes above. */
const NEAR_BOTTOM = 150;
/** Long enough that a pointer passing by shows nothing, and that help is not in the way. */
export const TIP_DELAY = { name: 300, help: 1000 };

/**
 * Shows a control's name on hover and keyboard focus, and what it is for when one stays there.
 * Leave out the name if the control already shows it.
 */
export function useTip(name: ReactNode, help?: string) {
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

  function show(element: Element, what: 'name' | 'help') {
    const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
    const [middle, centre] = [top + height / 2, left + width / 2];
    if (centre < NEAR_SIDE) setPlace({ side: 'right', left: right + GAP, top: middle });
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
    if (name !== null) later('name', nameDelay);
    if (help) later('help', TIP_DELAY.help);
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
