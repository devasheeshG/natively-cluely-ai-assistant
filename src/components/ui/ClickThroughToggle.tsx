import React, { useLayoutEffect, useRef, useState } from 'react';
import { MousePointer2 } from 'lucide-react';

/**
 * The overlay's click-through (mouse passthrough) button.
 *
 * Once click-through is on nothing on the overlay can be clicked — including
 * this button — so the hotkey is the only way back out, and the button's job
 * is to show the exit shortcut whenever the mode is active. Turning it off
 * collapses the pill back to the toolbar icon.
 *
 * The pill opens to exactly the width its label needs, measured from the
 * label itself: a fixed width clipped "to exit" on Windows, where the key caps
 * read `Ctrl` `Shift` rather than `⌘` `⇧`.
 *
 * Styling lives in index.css (`.ov-ct*`): the idle state is the toolbar's
 * bare icon (`overlay-bare-icon`); edge strength is a per-theme token because
 * a 42% accent line is right on the dark panels and a hard navy rule on the
 * pale light shell.
 */
export interface ClickThroughToggleProps {
  on: boolean;
  onToggle: () => void;
  /** Display keys of the exit shortcut, e.g. ['Ctrl', 'Shift', 'B']. */
  keys: string[];
  /** The words after the keys, e.g. t('to exit'). */
  exitLabel: string;
  ariaLabel: string;
}

/** 8 left pad + 14 icon + 7 gap + label + 9 right pad. */
export const CLICK_THROUGH_PILL_CHROME_PX = 38;

const ClickThroughToggle: React.FC<ClickThroughToggleProps> = ({
  on,
  onToggle,
  keys,
  exitLabel,
  ariaLabel,
}) => {
  const [labelWidth, setLabelWidth] = useState(0);
  const labelRef = useRef<HTMLSpanElement>(null);
  // The label is always laid out (just transparent), so it can be measured
  // whenever its contents change — the caps change with the platform and the
  // user's own binding.
  useLayoutEffect(() => {
    const el = labelRef.current;
    if (!el) return;
    const measure = () => setLabelWidth(Math.ceil(el.getBoundingClientRect().width));
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => observer?.disconnect();
  }, [keys, exitLabel]);

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={ariaLabel}
      data-state={on ? 'on' : undefined}
      data-phase={on ? 'expanded' : 'off'}
      aria-description={on ? `${keys.join(' ')} ${exitLabel}` : undefined}
      className="ov-ct w-7 h-7 rounded-[9px] flex items-center interaction-base interaction-press overlay-bare-icon"
      style={{ ['--ov-ct-w' as string]: `${labelWidth + CLICK_THROUGH_PILL_CHROME_PX}px` }}
    >
      {/* A solid cursor, not the dashed one it was (the owner, 2026-10-30). */}
      <MousePointer2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
      <span ref={labelRef} className="ov-ct-label" aria-hidden>
        {/* --ov-ct-i: each item's place in the stagger as the pill opens (index.css). */}
        {keys.map((key, i) => (
          <kbd key={i} className="ov-ct-key" style={{ ['--ov-ct-i' as string]: i }}>{key}</kbd>
        ))}
        <span className="ov-ct-exit" style={{ ['--ov-ct-i' as string]: keys.length }}>{exitLabel}</span>
      </span>
    </button>
  );
};

export default ClickThroughToggle;
