import { EmptyMark, FullMark, HalfMark } from '@colosseum/ui/icons/icons';
import type { Outcome } from '@/sophrosyne/journal';

const MARK = { held: FullMark, struggled: HalfMark, slipped: EmptyMark };

/** The shape says as much as the color. */
export function OutcomeMark({ outcome, size = 18 }: { outcome: Outcome; size?: number }) {
  const Mark = MARK[outcome];
  return <Mark size={size} />;
}
