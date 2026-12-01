// Run with: node test/freq-dial.test.mjs
// Pure logic of the interactive frequency tuning bar (src/client/freq-dial.js):
// drag step velocity, px->Hz accumulation, per-digit place values, the vernier
// ruler offset, and the outbound setFrequency throttle.
//
// src/client/freq-dial.js uses ESM `export`, but package.json is "commonjs",
// so a direct .js import would be parsed as CommonJS. Sidestepped the same way
// ft8-qso.test.mjs does: copy to a temporary .mjs file, which Node always
// treats as ESM regardless of package.json.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(__dirname, '..', 'src', 'client', 'freq-dial.js');
const tmpPath = path.join(os.tmpdir(), `freq-dial-test-${process.pid}.mjs`);
fs.copyFileSync(sourcePath, tmpPath);

let FINE_STEP_HZ;
let COARSE_STEP_HZ;
let stepPer10px;
let pxToHz;
let freqDigits;
let vernierOffsetPx;
let createThrottledSender;
let clampHz;
try {
  ({ FINE_STEP_HZ, COARSE_STEP_HZ, stepPer10px, pxToHz, freqDigits, vernierOffsetPx, createThrottledSender, clampHz } =
    await import(`file://${tmpPath}`));
} finally {
  fs.rmSync(tmpPath, { force: true });
}

let failures = 0;
function check(cond, msg) {
  if (cond) console.log(`ok - ${msg}`);
  else {
    console.error(`FAIL - ${msg}`);
    failures++;
  }
}

// --- stepPer10px(): drag velocity picks fine vs coarse ---
check(stepPer10px(0) === FINE_STEP_HZ, 'a still/slow drag steps fine (100 Hz)');
check(stepPer10px(149) === FINE_STEP_HZ, 'just under the threshold is still fine');
check(stepPer10px(150) === COARSE_STEP_HZ, 'at the 150 px/s threshold it goes coarse (1 kHz)');
check(stepPer10px(600) === COARSE_STEP_HZ, 'a fast swipe steps coarse');
check(stepPer10px(-300) === COARSE_STEP_HZ, 'speed is magnitude, direction-independent');

// --- pxToHz(): whole steps + carried remainder, both directions ---
{
  const a = pxToHz(25, FINE_STEP_HZ);
  check(a.hz === 200 && a.remainderPx === 5, `25 px fine -> 200 Hz, 5 px carried, got ${JSON.stringify(a)}`);
  const b = pxToHz(-25, FINE_STEP_HZ);
  check(b.hz === -200 && b.remainderPx === -5, `-25 px fine -> -200 Hz, -5 px carried, got ${JSON.stringify(b)}`);
  const c = pxToHz(9, FINE_STEP_HZ);
  check(c.hz === 0 && c.remainderPx === 9, `under 10 px steps nothing and carries it all, got ${JSON.stringify(c)}`);
  const d = pxToHz(25, COARSE_STEP_HZ);
  check(d.hz === 2000 && d.remainderPx === 5, `25 px coarse -> 2000 Hz, 5 px carried, got ${JSON.stringify(d)}`);
}

// --- freqDigits(): per-digit place values and grouped rendering ---
{
  const d = freqDigits(14175000);
  const grouped = d.map((x) => x.char).join('');
  check(grouped === '14.175.000', `14.175 MHz renders grouped as 14.175.000, got "${grouped}"`);
  const steps = d.filter((x) => x.stepHz !== null).map((x) => x.stepHz);
  check(
    JSON.stringify(steps) === JSON.stringify([1e7, 1e6, 1e5, 1e4, 1e3, 1e2, 1e1, 1e0]),
    `place values run 10 MHz down to 1 Hz, got ${JSON.stringify(steps)}`
  );
  const dots = d.filter((x) => x.stepHz === null);
  check(dots.length === 2 && dots.every((x) => x.char === '.'), 'the two "." separators carry no step');
}
{
  const d = freqDigits(1800000); // 1.8 MHz: single whole digit
  const grouped = d.map((x) => x.char).join('');
  check(grouped === '1.800.000', `1.8 MHz renders as 1.800.000, got "${grouped}"`);
  check(d[0].char === '1' && d[0].stepHz === 1e6, 'the single MHz digit steps 1 MHz');
}
{
  const d = freqDigits(144250000); // 144.25 MHz: three whole digits
  check(d[0].stepHz === 1e8 && d[1].stepHz === 1e7 && d[2].stepHz === 1e6, '3-digit MHz runs 100/10/1 MHz');
}

// --- vernierOffsetPx(): 10px per 100 Hz, zero on a 10 kHz boundary ---
check(vernierOffsetPx(14170000) === 0, 'on a 10 kHz boundary the ruler offset is 0');
check(vernierOffsetPx(14175000) === -500, '5 kHz into the 10 kHz window is -500 px');
check(vernierOffsetPx(14170100) === -10, '100 Hz up is -10 px (one minor tick)');
check(vernierOffsetPx(14179900) === -990, 'just below the next boundary is -990 px (wraps cleanly to 0)');

// --- createThrottledSender(): <=1 send per interval + trailing flush ---
{
  let t = 0;
  const now = () => t;
  const sent = [];
  const s = createThrottledSender({ intervalMs: 60, send: (v) => sent.push(v), now });
  s.call(1); // t=0, nothing sent yet -> leading send
  s.call(2); // t=0, within interval -> held
  t = 30;
  s.call(3); // still within interval -> held (supersedes 2)
  t = 70;
  s.call(4); // interval elapsed -> send 4
  check(JSON.stringify(sent) === JSON.stringify([1, 4]), `throttle sends leading + next-after-interval, got ${JSON.stringify(sent)}`);
  s.call(5); // t=70, within interval of last send -> held
  s.flush(); // trailing send guarantees the final value
  check(JSON.stringify(sent) === JSON.stringify([1, 4, 5]), `flush() sends the pending final value, got ${JSON.stringify(sent)}`);
  s.flush(); // nothing pending -> no duplicate
  check(sent.length === 3, 'a second flush with nothing pending sends nothing');
}

// --- createThrottledSender().cancel(): drop a queued trailing value ---
{
  let t = 0;
  const now = () => t;
  const sent = [];
  const s = createThrottledSender({ intervalMs: 60, send: (v) => sent.push(v), now });
  s.call(1); // t=0 -> leading send
  s.call(2); // within interval -> pending
  s.cancel(); // drop the pending value
  s.flush(); // nothing to flush now
  check(JSON.stringify(sent) === JSON.stringify([1]), `cancel() drops the queued value, got ${JSON.stringify(sent)}`);
}

// --- clampHz(): server range + rounding ---
check(clampHz(0) === 1 && clampHz(-5) === 1, 'clamps up to the 1 Hz floor');
check(clampHz(1e11) === 9999999999, 'clamps down to the 9999999999 Hz ceiling');
check(clampHz(14175000.6) === 14175001, 'rounds to the nearest Hz');

if (failures > 0) {
  console.error(`\n${failures} test(s) failed.`);
  process.exit(1);
} else {
  console.log('\nAll tests passed.');
}
