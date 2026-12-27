import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslations } from 'use-intl';
import { hexToHsv, hsvToHex, readColor, type Hsv } from '@colosseum/core/color';
import styles from '@colosseum/ui/components/ColorField.module.css';
import { IconButton } from '@colosseum/ui/components/IconButton';
import sliderStyles from '@colosseum/ui/components/Slider.module.css';
import { usePopup } from '@colosseum/ui/hooks/usePopup';
import { DropperIcon } from '@colosseum/ui/icons/icons';

interface ColorFieldProps {
  label: string;
  /** Always lowercase #rrggbb. */
  value: string;
  onChange: (value: string) => void;
}

/** Not in every browser, nor in TypeScript's own list. */
interface Dropper {
  open: () => Promise<{ sRGBHex: string }>;
}
declare global {
  interface Window {
    EyeDropper?: new () => Dropper;
  }
}

const STEP = 0.01;
const LEAP = 0.1;

const unit = (value: number) => Math.min(Math.max(value, 0), 1);
const percent = (value: number) => Math.round(value * 100);

/** Pick a color by eye, or type it as hex, RGB or HSL. */
export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const t = useTranslations('color');
  const id = useId();
  const plane = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [held, setHeld] = useState<Hsv>(() => hexToHsv(value));
  const { trigger, open, present, show, close, onBlur, popup } = usePopup({
    needs: 330,
    tallest: 420,
  });

  // Gray has no hue and black no saturation, so where the handles were is remembered.
  const { h, s, v } = hsvToHex(held) === value ? held : hexToHsv(value);

  useEffect(() => {
    if (open) plane.current?.focus();
  }, [open]);

  function pick(next: Partial<Hsv>) {
    const color = { h, s, v, ...next };
    setHeld(color);
    setDraft(null);
    onChange(hsvToHex(color));
  }

  function type(text: string) {
    const color = readColor(text);
    setDraft(text);
    if (color) onChange(color);
  }

  function dragTo(event: PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    pick({
      s: unit((event.clientX - box.left) / box.width),
      v: unit(1 - (event.clientY - box.top) / box.height),
    });
  }

  function onPlaneKey(event: KeyboardEvent) {
    const by = event.shiftKey ? LEAP : STEP;
    const moves: Record<string, Partial<Hsv>> = {
      ArrowLeft: { s: unit(s - by) },
      ArrowRight: { s: unit(s + by) },
      ArrowDown: { v: unit(v - by) },
      ArrowUp: { v: unit(v + by) },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    pick(move);
  }

  async function pickFromScreen(Dropper: NonNullable<Window['EyeDropper']>) {
    // Rejects when the person changes their mind.
    const picked = await new Dropper().open().catch(() => null);
    const color = picked && readColor(picked.sRGBHex);
    if (color) onChange(color);
  }

  const Dropper = present ? window.EyeDropper : undefined;
  return (
    // Only notices the focus leaving, and Escape.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className={styles.field}
      onBlur={onBlur}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.stopPropagation();
        close();
      }}
    >
      <label htmlFor={id}>{label}</label>
      <div className={styles.inputs}>
        <button
          ref={trigger}
          type="button"
          className={styles.swatch}
          aria-label={t('pick', { label })}
          aria-haspopup="dialog"
          aria-expanded={open}
          style={{ backgroundColor: value }}
          onClick={() => (open ? close() : show())}
        />
        <input
          id={id}
          value={draft ?? value}
          maxLength={48}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={draft !== null && readColor(draft) === null}
          onChange={(event) => type(event.target.value)}
          onBlur={() => setDraft(null)}
        />
        {present && (
          <div {...popup} role="dialog" aria-label={t('pick', { label })} tabIndex={-1}>
            <div className={styles.picker}>
              <div
                ref={plane}
                role="slider"
                tabIndex={0}
                className={styles.plane}
                aria-label={t('plane')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent(s)}
                aria-valuetext={t('planeValue', { saturation: percent(s), brightness: percent(v) })}
                style={{ backgroundColor: hsvToHex({ h, s: 1, v: 1 }) }}
                onKeyDown={onPlaneKey}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  dragTo(event);
                }}
                onPointerMove={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) dragTo(event);
                }}
              >
                <span
                  className={styles.handle}
                  style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, backgroundColor: value }}
                />
              </div>
              <div className={styles.row}>
                <input
                  type="range"
                  className={`${sliderStyles.range} ${styles.hue}`}
                  aria-label={t('hue')}
                  aria-valuetext={`${Math.round(h)}°`}
                  min={0}
                  max={359}
                  step={1}
                  value={Math.round(h)}
                  onChange={(event) => pick({ h: event.target.valueAsNumber })}
                />
                {Dropper && (
                  <IconButton
                    label={t('dropper')}
                    icon={<DropperIcon />}
                    onClick={() => void pickFromScreen(Dropper)}
                  />
                )}
              </div>
              <p className={styles.hint}>{t('hint')}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
