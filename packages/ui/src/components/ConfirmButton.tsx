import { useState } from 'react';
import { Button } from '@colosseum/ui/components/Button';
import { useLinger } from '@colosseum/ui/hooks/useLinger';

interface ConfirmButtonProps {
  label: string;
  /** Replaces `label` after the first press, and asks whether to go ahead. */
  question: string;
  cancel: string;
  disabled?: boolean;
  onConfirm: () => void;
}

/** For what cannot be undone: acts on the second press, and offers a way back. */
export function ConfirmButton(props: ConfirmButtonProps) {
  const { label, question, cancel, disabled = false, onConfirm } = props;
  const [armed, setArmed] = useState(false);
  const back = useLinger(armed);
  return (
    <>
      <Button
        variant="quiet"
        disabled={disabled}
        onClick={() => {
          if (armed) onConfirm();
          setArmed(!armed);
        }}
      >
        {armed ? question : label}
      </Button>
      {back.present && (
        <span {...back.motion}>
          <Button variant="quiet" onClick={() => setArmed(false)}>
            {cancel}
          </Button>
        </span>
      )}
    </>
  );
}
