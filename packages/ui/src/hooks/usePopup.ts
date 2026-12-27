import { useRef, useState, type FocusEvent } from 'react';
import { useLinger } from '@colosseum/ui/hooks/useLinger';
import styles from '@colosseum/ui/hooks/usePopup.module.css';

const GAP = 6;

/**
 * Something that opens from a button. It goes below, or above when there is less room than
 * `needs`, but never over the button.
 */
export function usePopup({ needs, tallest }: { needs: number; tallest: number }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [{ above, height }, setPlacement] = useState({ above: false, height: tallest });
  const { present, motion } = useLinger(open);

  return {
    trigger,
    open,
    /** Whether to render it: true a little longer than `open`. */
    present,
    show: () => {
      const box = trigger.current?.getBoundingClientRect();
      if (!box) return;
      const below = window.innerHeight - box.bottom - GAP * 2;
      const overhead = box.top - GAP * 2;
      const isAbove = below < needs && overhead > below;
      setPlacement({ above: isAbove, height: Math.min(isAbove ? overhead : below, tallest) });
      setOpen(true);
    },
    close: () => {
      setOpen(false);
      trigger.current?.focus();
    },
    /** For the element around both the button and what it opens. */
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    },
    popup: {
      className: styles.popup,
      'data-above': above,
      style: { maxHeight: height },
      ...motion,
    },
  };
}
