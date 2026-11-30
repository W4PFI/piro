/**
 * Pure helpers for the interactive frequency tuning bar (see app.js for the
 * DOM wiring and docs/ui-notes.md). No DOM or network here, so
 * test/freq-dial.test.mjs can exercise the maths directly. Frequencies are
 * always integer hertz.
 */

export const FINE_STEP_HZ = 100; // slow drag / plain wheel notch (SSB/CW fine tuning)
export const COARSE_STEP_HZ = 1000; // fast swipe / shift-wheel (coarse scanning)
export const VELOCITY_THRESHOLD_PX_PER_SEC = 150; // at/above this a drag steps coarse
export const DRAG_THRESHOLD_PX = 5; // below this a pointer gesture is a tap, not a scrub
export const PX_PER_STEP = 10; // 10 px of travel = one step unit

/** The Hz-per-10px a drag uses, chosen by its speed. */
export function stepPer10px(velocityPxPerSec) {
  return Math.abs(velocityPxPerSec) >= VELOCITY_THRESHOLD_PX_PER_SEC ? COARSE_STEP_HZ : FINE_STEP_HZ;
}

/**
 * Convert signed drag travel (positive = tune up) into whole-step Hz plus the
 * leftover px to carry forward, so sub-10px movement accumulates across moves
 * rather than being thrown away.
 * @returns {{hz: number, remainderPx: number}}
 */
export function pxToHz(signedPx, stepHzPer10px) {
  const steps = Math.trunc(signedPx / PX_PER_STEP);
  return { hz: steps * stepHzPer10px, remainderPx: signedPx - steps * PX_PER_STEP };
}

/**
 * Per-digit breakdown of a frequency for the grouped display "14.175.000".
 * Each entry is {char, stepHz}; stepHz is null for the "." separators, and
 * otherwise the place value of that digit in Hz (so a wheel over it steps by
 * exactly that). The whole-MHz part may be 1+ digits (1.8 MHz ... 144 MHz).
 * @returns {{char: string, stepHz: number|null}[]}
 */
export function freqDigits(hz) {
  const s = (hz / 1e6).toFixed(6); // always "W.FFFFFF"
  const [whole, frac] = s.split('.');
  const out = [];
  for (let i = 0; i < whole.length; i++) {
    out.push({ char: whole[i], stepHz: 10 ** (6 + (whole.length - 1 - i)) });
  }
  out.push({ char: '.', stepHz: null });
  for (let j = 0; j < 6; j++) {
    if (j === 3) out.push({ char: '.', stepHz: null }); // group the kHz from the Hz
    out.push({ char: frac[j], stepHz: 10 ** (5 - j) });
  }
  return out;
}

/**
 * The vernier ruler's horizontal offset in px for a frequency: minor ticks
 * every 100 Hz at 10 px, so a full 10 kHz is 1000 px and the ruler wraps
 * seamlessly. 0 on a 10 kHz boundary; negative as frequency rises so the
 * ticks slide left beneath the fixed centre needle.
 */
export function vernierOffsetPx(hz) {
  const within = ((hz % 10000) + 10000) % 10000; // 0..9999, safe for negatives
  return -(within / 100) * 10;
}

/**
 * Outbound setFrequency throttle: at most one send per intervalMs
 * (leading-edge, driven by the stream of calls during a drag/scroll) plus a
 * trailing flush() for the final value when the gesture ends, so the radio
 * always settles on exactly what is shown. `now` is injectable for tests.
 */
export function createThrottledSender({ intervalMs = 60, send, now = () => Date.now() } = {}) {
  let lastSent = -Infinity;
  let pending = null;
  let hasPending = false;
  function flush() {
    if (!hasPending) return;
    lastSent = now();
    hasPending = false;
    const v = pending;
    pending = null;
    send(v);
  }
  function call(value) {
    pending = value;
    hasPending = true;
    if (now() - lastSent >= intervalMs) flush();
  }
  // Drop any pending trailing value without sending it (used when tuning
  // becomes blocked mid-gesture so a queued send is not delivered late).
  function cancel() {
    hasPending = false;
    pending = null;
  }
  return { call, flush, cancel };
}

/** Clamp to the server's accepted integer-Hz range. */
export function clampHz(hz) {
  return Math.max(1, Math.min(9999999999, Math.round(hz)));
}
