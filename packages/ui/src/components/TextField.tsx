import {
  useId,
  type HTMLAttributes,
  type HTMLInputTypeAttribute,
  type KeyboardEvent,
  type RefCallback,
} from 'react';
import styles from '@colosseum/ui/components/TextField.module.css';

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Called when the person finishes: on leaving the field, or pressing Enter in a single line. */
  onCommit?: () => void;
  hint?: string;
  placeholder?: string;
  type?: HTMLInputTypeAttribute;
  inputMode?: HTMLAttributes<HTMLElement>['inputMode'];
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  /** Multiline text to be read, rather than code: set in the normal face and spell-checked. */
  prose?: boolean;
  /** For a multiline answer: Enter sends the form, and Shift+Enter starts a new line. */
  submitOnEnter?: boolean;
  inputRef?: RefCallback<HTMLElement>;
}

function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
  // While composing Japanese, Enter accepts the suggestion and must not send.
  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
  event.preventDefault();
  event.currentTarget.form?.requestSubmit();
}

export function TextField(props: TextFieldProps) {
  const { label, value, onChange, onCommit, hint, type = 'text', multiline = false } = props;
  const id = useId();
  const shared = {
    id,
    ref: props.inputRef,
    value,
    placeholder: props.placeholder,
    inputMode: props.inputMode,
    maxLength: props.maxLength,
    autoComplete: 'off',
    spellCheck: props.prose ?? false,
    'aria-describedby': hint ? `${id}-hint` : undefined,
    onBlur: onCommit,
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea
          {...shared}
          rows={props.rows ?? 8}
          className={props.submitOnEnter || props.prose ? undefined : styles.code}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={props.submitOnEnter ? sendOnEnter : undefined}
        />
      ) : (
        <input
          {...shared}
          type={type}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onCommit?.();
          }}
        />
      )}
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}
