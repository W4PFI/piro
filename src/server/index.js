'use strict';

const fs = require('fs');
const path = require('path');
const { CivDriver, KNOWN_RADIO_ADDR, parseKeyLine } = require('../civ');
const { createLanRadio } = require('./lan-config');
const { EVENT } = require('./protocol');
const { ControlServer, parseAllowedOrigins } = require('./ws-server');
const { AudioBridge } = require('./audio-bridge');
const { ScopeBridge } = require('./scope-bridge');
const { CwDecoderBridge } = require('./cw-decoder-bridge');
const { RigctlServer } = require('./rigctl-server');
const { IcomLanServer } = require('./icom-lan-server');
const { watchRadio } = require('./radio-watch');
const { loginConfigErrors } = require('./login-proxy');
const { parseScopeLevels } = require('./scope-levels');
const { RttyDecoderBridge } = require('./rtty-decoder-bridge');
const { JttyDecoderBridge } = require('./jtty-decoder-bridge');
const { OliviaDecoderBridge } = require('./olivia-decoder-bridge');
const { clampOliviaCentre } = require('../audio/olivia-dsp');
const { HellDecoderBridge } = require('./hell-decoder-bridge');
const { SstvDecoderBridge } = require('./sstv-decoder-bridge');
const { SstvTxBridge, DEFAULT_SSTV_TX_MODE } = require('./sstv-tx-bridge');
const { EasypalTxBridge, easypalTxConfig } = require('./easypal-tx-bridge');
const { VaraBridge, varaConfig } = require('./vara-bridge');
const { Js8Bridge } = require('./js8-bridge');
const { SttBridge, sttConfig } = require('./stt-bridge');
const { WsprBridge, parseBandList, WSPR_DIAL_HZ } = require('./wspr-bridge');
const { FaxDecoderBridge } = require('./fax-decoder-bridge');
const { EasypalDecoderBridge } = require('./easypal-decoder-bridge');
const { BandConditions } = require('./band-conditions');
// Outgoing connections: give far-away servers (Europe is ~300 ms from Australia) time to answer; see net-options.js.
require('./net-options').applyDefaults();
const { MODES: SSTV_MODES } = require('../audio/sstv-modes');
const { clampHellTone } = require('../audio/hell-rx');
const { Ft8Bridge } = require('../audio/ft8-bridge');
const { TtyBridge } = require('../audio/tty-bridge');
const { CwTxBridge } = require('./cw-tx-bridge');
const { CwPaddleBridge } = require('./cw-paddle-bridge');
const { RadeBridge } = require('./rade-bridge');
const { FreeDvReporterBridge } = require('./freedv-reporter');

const SERIAL_PATH = process.env.CIV_SERIAL_PATH || '/dev/ttyUSB0';
const CIV_CONNECTION = (process.env.CIV_CONNECTION || 'usb').toLowerCase();

// CW paddle keying (see server/cw-paddle-bridge.js). CW_KEY_LINE=dtr or rts
// keys CW with that line of the CI-V USB serial port; set the radio's
// Menu > Set > Connectors > USB SEND/Keying > USB Keying (CW) to the same
// line. Unset (or off): the paddle keys with CI-V PTT, as before.
// CW_PADDLE_DELAY_MS: how long elements are held so they can be replayed
// with even timing (more for a jittery link, less at home).
const CW_KEY_LINE = (() => {
  const { line, valid } = parseKeyLine(process.env.CW_KEY_LINE);
  if (!valid) console.warn(`CW_KEY_LINE="${process.env.CW_KEY_LINE}" is not dtr, rts or off; the CW paddle will key with CI-V PTT.`);
  return line;
})();
const CW_PADDLE_DELAY_MS = (() => {
  const raw = process.env.CW_PADDLE_DELAY_MS;
  if (raw === undefined || raw.trim() === '') return 250;
  const v = Number(raw);
  if (Number.isFinite(v) && v >= 50 && v <= 1000) return Math.round(v);
  console.warn(`CW_PADDLE_DELAY_MS="${raw}" is not 50 to 1000; using 250.`);
  return 250;
})();
const RADIO_MODEL = process.env.CIV_RADIO_MODEL; // e.g. "IC-7300"
// TX echo: in a voice mode (SSB, AM, FM or FreeDV), a browser's mic audio
// is also sent to every other browser, so people sharing the radio hear
// each other transmit (a group net, say). On unless set to 0/false/off/no.
const TX_AUDIO_ECHO = !/^(0|false|off|no)$/i.test((process.env.TX_AUDIO_ECHO || '').trim());
// Hamlib-style control port (rigctl-server.js), for loggers and programs
// using "Hamlib NET rigctl". Off unless RIGCTL_PORT is set (4532 is
// Hamlib's usual port). RIGCTL_HOST: 127.0.0.1 (programs on the Pi only)
// unless set, e.g. to 0.0.0.0 for other computers. RIGCTL_PTT=true lets
// those programs key the radio; without it they can't ("T 0" always works).
const RIGCTL_PORT = (() => {
  const raw = process.env.RIGCTL_PORT;
  if (raw === undefined || raw.trim() === '') return null;
  const v = Number(raw);
  if (Number.isInteger(v) && v >= 1 && v <= 65535) return v;
  console.warn(`RIGCTL_PORT="${raw}" is not a port number (1 to 65535); the rigctl port is off.`);
  return null;
})();
const RIGCTL_HOST = (process.env.RIGCTL_HOST || '127.0.0.1').trim();
// Icom LAN server (icom-lan-server.js): programs written for Icom's network
// protocol (wfview, RS-BA1 and others) can use the radio. Off unless
// ICOM_SERVER_PORT is set (50001 is Icom's usual control port; CI-V and
// audio use the next two). It needs ICOM_SERVER_USERNAME and
// ICOM_SERVER_PASSWORD. While a client has the radio, PiRO is paused.
const ICOM_SERVER_PORT = (() => {
  const raw = process.env.ICOM_SERVER_PORT;
  if (raw === undefined || raw.trim() === '') return null;
  const v = Number(raw);
  if (Number.isInteger(v) && v >= 1 && v <= 65533) return v;
  console.warn(`ICOM_SERVER_PORT="${raw}" is not a port number (1 to 65533); the Icom LAN server is off.`);
  return null;
})();
const ICOM_SERVER_HOST = (process.env.ICOM_SERVER_HOST || '0.0.0.0').trim();
// Optional: advertise a different CI-V address to the Icom LAN server's
// clients, so one that detects the radio model from the address (e.g.
// SDR-Control, which only uses network audio for a networked model) can be
// told this is, say, an IC-7300MK2 (0xB6). Accepts a known model name or hex
// (0xB6 / B6); CI-V is translated both ways to the real radio.
const ICOM_SERVER_EMULATE = (() => {
  const raw = (process.env.ICOM_SERVER_EMULATE || '').trim();
  if (!raw) return undefined;
  const byName = KNOWN_RADIO_ADDR[raw.toUpperCase()];
  if (byName != null) return byName;
  const m = raw.match(/^(?:0x)?([0-9a-fA-F]{1,2})$/);
  if (m) return parseInt(m[1], 16);
  console.warn(`ICOM_SERVER_EMULATE="${raw}" is not a CI-V address (hex like 0xB6) or known model; not emulating.`);
  return undefined;
})();
// Optional: exit (systemd restarts PiRO, reopening the serial port) once the
// radio hasn't answered CI-V for this many minutes. Off unless set: it
// can't fix a radio whose CI-V hung, and a radio switched off would mean a
// restart every N minutes. See radio-watch.js.
const CIV_SILENT_RESTART_MINUTES = (() => {
  const raw = process.env.CIV_SILENT_RESTART_MINUTES;
  if (raw === undefined || raw.trim() === '' || raw.trim() === '0') return 0;
  const v = Number(raw);
  if (Number.isFinite(v) && v >= 1 && v <= 1440) return v;
  console.warn(`CIV_SILENT_RESTART_MINUTES="${raw}" is not 1 to 1440; it is off.`);
  return 0;
})();
const RIGCTL_PTT = /^(1|true|yes|on)$/i.test((process.env.RIGCTL_PTT || '').trim());
// Must match the radio's own "CI-V USB Baud Rate" menu setting exactly —
// defaults to 19200 (CivDriver's own default) if unset. Spectrum scope
// data is high-volume enough that some setups need this raised (115200 is
// common) — see docs/civ-notes.md.
const CIV_BAUD_RATE = process.env.CIV_BAUD_RATE ? parseInt(process.env.CIV_BAUD_RATE, 10) : undefined;
const WS_PORT = process.env.WS_PORT ? parseInt(process.env.WS_PORT, 10) : 8080;
// Displayed as both the browser tab title and the on-screen heading —
// see docs/ui-notes.md for why this is sent to the client at connect
// time rather than baked into the served HTML.
const SCREEN_TITLE = process.env.SCREEN_TITLE || 'PiRO';
// The app's own version, shown next to SCREEN_TITLE — see docs/ui-notes.md.
// Read from src/client/sw.js's own CACHE_NAME ("piro-shell-v62"
// -> "62") rather than package.json's version field: CACHE_NAME is the
// number that actually has to be bumped on every client-affecting change
// (see docs/pwa-notes.md's "bump this on every client change" section) —
// package.json's version was a SEPARATE number nobody was maintaining, so
// the on-screen version sat frozen at "v0.1.0" release after release while
// the shell cache version underneath it kept moving. Deriving it from
// sw.js instead means the on-screen number and the thing that actually
// governs whether a browser fetches the new shell can never drift apart,
// and there's exactly one version number to remember to bump, not two.
// Falls back to package.json's version if sw.js is ever missing/unreadable
// or CACHE_NAME doesn't match the expected "...-vN" shape, so a broken
// read here never crashes startup.
function readAppVersion() {
  try {
    const swSource = fs.readFileSync(path.join(__dirname, '..', 'client', 'sw.js'), 'utf8');
    const match = swSource.match(/CACHE_NAME\s*=\s*'[^']*-v(\d+)'/);
    if (match) return match[1];
  } catch {
    // fall through to the package.json fallback below
  }
  return require('../../package.json').version;
}
const APP_VERSION = readAppVersion();
// The operator's own callsign/grid locator, used to build the default FT8
// CQ message ("CQ {CALLSIGN} {MAIDENHEAD}") and to drive the guided FT8
// QSO sequencer (see src/client/ft8-qso.js and docs/ui-notes.md) — neither
// exists anywhere else in this app (CI-V has no concept of "my callsign"),
// so this is the one place it's configured. Both are optional: with
// either unset, the FT8 composer simply starts empty and the guided
// sequence stays inactive, exactly like before this feature existed,
// rather than sending a broken/half-built message.
const STATION_CALLSIGN = process.env.STATION_CALLSIGN || null;
const STATION_GRID = process.env.STATION_GRID || null;

// FT8/FT4 Auto mode: when Auto is on and you call CQ, how many times the
// server re-sends your CQ automatically if no one answers (the parity-correct
// CQ goes out every second slot, like WSJT-X). Your own first CQ isn't
// counted; after this many unanswered auto-CQs the server stops and leaves
// Auto armed for your next call. 0 disables auto-repeat (watch only, as
// before). Default 5. See src/server/ft8-auto-sequencer.js.
const FT8_AUTO_CQ_REPEATS = (() => {
  const raw = process.env.FT8_AUTO_CQ_REPEATS;
  if (raw == null || raw.trim() === '') return 5;
  const n = parseInt(raw, 10);
  if (!Number.isInteger(n) || n < 0) {
    console.warn(`FT8_AUTO_CQ_REPEATS="${raw}" is not a non-negative integer; using 5.`);
    return 5;
  }
  return n;
})();

// Where the source of this running copy is. PiRO is AGPL-3.0-only (see
// README.md's "Licence" section, and models/deepcw/NOTICE.md for why), so
// everyone who uses it over the network may have its source. The page's
// title links here. Unset, it is PiRO's own repository, which is right for
// an unchanged copy; a copy with changes must point at its own source.
const PIRO_REPOSITORY_URL = 'https://github.com/StevPem/piro';
const SOURCE_CODE_URL = (process.env.SOURCE_CODE_URL || '').trim() || PIRO_REPOSITORY_URL;

// FreeDV Reporter (https://qso.freedv.org) — reports this station's
// presence/frequency/TX state to the live FreeDV activity map whenever the
// client's FreeDV chip is armed. Reuses STATION_CALLSIGN/STATION_GRID
// above (same precondition as PSK Reporter below: reporting is a no-op
// without both) and is otherwise on by default, matching this app's own
// established convention for those two env vars (see pskSpotEnabled).
// Set FREEDV_REPORTER_ENABLED=0 to opt out without having to unset the
// callsign/grid used elsewhere (FT8 CQ messages, PSK Reporter). See
// src/server/freedv-reporter.js.
const FREEDV_REPORTER_ENABLED = !/^(0|false)$/i.test(process.env.FREEDV_REPORTER_ENABLED || '1');
// Override only for testing against a self-hosted FreeDV Reporter
// instance — unset uses the real public service.
const FREEDV_REPORTER_HOST = process.env.FREEDV_REPORTER_HOST || undefined;

// Audio is optional: only enabled if AUDIO_RX_DEVICE is set. Find your
// device names on the Pi with `arecord -l` / `aplay -l` — the radio's USB
// audio codec typically shows up as its own card, e.g. "plughw:1,0".
const AUDIO_RX_DEVICE = process.env.AUDIO_RX_DEVICE;
const AUDIO_TX_DEVICE = process.env.AUDIO_TX_DEVICE || AUDIO_RX_DEVICE;
const AUDIO_SAMPLE_RATE = process.env.AUDIO_SAMPLE_RATE
  ? parseInt(process.env.AUDIO_SAMPLE_RATE, 10)
  : 48000;
const AUDIO_CHANNELS = process.env.AUDIO_CHANNELS ? parseInt(process.env.AUDIO_CHANNELS, 10) : 1;
// Each browser picks raw PCM (LAN) or compressed audio (remote) for itself;
// see src/server/audio-bridge.js. AUDIO_OPUS_BITRATE sets the Opus rate.
if (process.env.AUDIO_CODEC) {
  console.warn('AUDIO_CODEC is no longer used: each browser now chooses full or compressed audio itself.');
}
const AUDIO_OPUS_BITRATE = (() => {
  const v = parseInt(process.env.AUDIO_OPUS_BITRATE || '', 10);
  if (!process.env.AUDIO_OPUS_BITRATE) return 24000;
  if (!(v >= 6000 && v <= 128000)) {
    console.warn(`AUDIO_OPUS_BITRATE=${process.env.AUDIO_OPUS_BITRATE} is not 6000-128000; using 24000.`);
    return 24000;
  }
  return v;
})();
// RNNoise speech-denoiser binary (see src/audio/rnnoise-filter.js and
// docs/ui-notes.md) for the "RNN" toggle button — expected on PATH by
// default (matching RADE_TX_BIN/RADE_RX_BIN's own default-to-PATH
// convention below), not a full path, since the real `rnnoise_demo`
// binary (github.com/xiph/rnnoise, built via its own autotools build) has
// to be installed separately and isn't bundled with this app. Only
// affects the RX audio actually broadcast to clients — never the raw
// capture stream CW/RTTY/FT8/RADE decode from, see audio-bridge.js's own
// doc comment. Purely a config default: AudioBridge is constructed
// regardless (same as RADE below), and this only matters once a client
// actually switches the toggle on.
const RNNOISE_BIN = process.env.RNNOISE_BIN || 'rnnoise_demo';
// Configures the "RNN" button's non-off wet ratios (this project's own
// examples/rnnoise_demo.c, patched 2026-09-30 to blend the denoised and
// original signal at a fixed ratio per level — see that file's header
// comment and docs/audio-notes.md). RNNOISE_WET is a comma-separated list
// of ratios, one per level, e.g. "0.25, 0.5, 0.75, 1.0" for the original
// 4-level 25/50/75/100% default this feature shipped with -- but the
// LIST LENGTH is itself configurable: 3 values makes a 4-state button
// (Off + 3), 6 values makes a 7-state one (Off + 6), and so on. Each
// value is clamped to [0, 1] (1.0 = fully denoised/stock rnnoise_demo
// behavior, 0.0 = fully original/no denoising); an entry that doesn't
// parse as a number is dropped with a warning rather than crashing
// startup. Unset, empty, or entirely-unparseable input falls back to the
// original "0.25, 0.5, 0.75, 1.0" default (also enforced in
// audio-bridge.js itself, so direct construction without going through
// this env var — e.g. in tests — gets the same default).
//
// This list feeds TWO places that must agree on how many levels exist:
// AudioBridge (which level actually maps to which wet ratio — see
// RNNOISE_WET_LEVELS below and audio-bridge.js's own `_rnnoiseWetLevels`)
// and ControlServer (which validates an incoming SET_RNNOISE_LEVEL
// request's range, and tells the client how many states to render its
// button with — see `rnnoiseLevelCount` in ws-server.js/app.js). Both are
// derived from this SAME parsed array below rather than each parsing the
// env var themselves, so they can't drift out of sync with each other.
function parseRnnoiseWetLevels(raw) {
  const DEFAULT = [0.25, 0.5, 0.75, 1.0];
  if (raw == null || raw.trim() === '') return DEFAULT;
  const values = raw.split(',').map((token) => {
    const trimmed = token.trim();
    const value = parseFloat(trimmed);
    if (Number.isNaN(value)) {
      console.warn(`[rnnoise] RNNOISE_WET: ignoring unparseable entry "${trimmed}"`);
      return null;
    }
    const clamped = Math.max(0, Math.min(value, 1));
    if (clamped !== value) {
      console.warn(`[rnnoise] RNNOISE_WET: clamping ${value} to ${clamped} (must be 0.0-1.0)`);
    }
    return clamped;
  }).filter((v) => v !== null);
  if (values.length === 0) {
    console.warn(`[rnnoise] RNNOISE_WET="${raw}" had no usable values -- falling back to the default (${DEFAULT.join(', ')})`);
    return DEFAULT;
  }
  return values;
}
const RNNOISE_WET_LEVELS = parseRnnoiseWetLevels(process.env.RNNOISE_WET);
// +1 for level 0 ("RNN Off"), which isn't itself one of the configured
// wet ratios — see RNNOISE_WET_LEVELS above.
const RNNOISE_LEVEL_COUNT = RNNOISE_WET_LEVELS.length + 1;

// Which generation of HamNoise's bundled WASM models the "HamNoise" toggle
// uses — see src/audio/hamnoise-filter.js's own doc comment on its
// `quality` option for the full reasoning. Defaults to 'classic' (the
// older, much cheaper single-GRU models): measured directly against the
// bundled binaries, the newer 'v2' band-split-RNN models this feature
// originally defaulted to cost roughly 36-53% of real time per hop of
// audio on a fast x86 development machine, single-threaded and
// synchronous — a Raspberry Pi's much slower single-core performance
// pushes that over 100%, meaning it can't keep up at all, pinning the
// server at 100% CPU with no error to report (nothing's failing, it's
// just permanently behind) rather than denoising anything. Only set
// HAMNOISE_QUALITY=v2 on hardware you've confirmed is fast enough to
// actually keep up with it in real time.
const HAMNOISE_QUALITY = process.env.HAMNOISE_QUALITY === 'v2' ? 'v2' : 'classic';

// RADE (FreeDV's neural-vocoder mode) codec binaries — see
// docs/ui-notes.md for how to build/install rade_c
// (github.com/freedv/rade_c) and what these tools each do. All optional:
// if unset, the bare command name is used (works if the binaries are on
// PATH, e.g. installed to /usr/local/bin as documented). RadeBridge itself
// is only ever instantiated alongside AudioBridge (see below) — RADE
// decoding/encoding reads and writes the same PCM stream audio playback
// uses, the same hard dependency CW/RTTY/FT8 already have. rade_c also
// ships a fourth tool, real2iq, but RadeBridge deliberately doesn't use it
// (a batch, whole-file tool — see rade-bridge.js's own doc comment and
// docs/ui-notes.md's "Real bug found" note), so there's no env var for it.
const RADE_TX_BIN = process.env.RADE_TX_BIN || 'radae_tx';
const RADE_RX_BIN = process.env.RADE_RX_BIN || 'radae_rx';
const LPCNET_DEMO_BIN = process.env.LPCNET_DEMO_BIN || 'lpcnet_demo';
// Must match on both ends of a link, same as any modem. Defaults to 'v1':
// per rade_c's own README, V1 is undeprecated and documented as stable,
// while V2 is explicitly described as "under active development" with a
// waveform/model/API "subject to change without notice" and upstream
// itself says "on-air use is not recommended at this stage" for V2 — see
// docs/ui-notes.md. Set RADE_VERSION=v2 only if you specifically want to
// experiment with the newer V2 waveform, at your own risk per upstream.
const RADE_VERSION = process.env.RADE_VERSION === 'v2' ? 'v2' : 'v1';
// Linear gain applied to the real part extracted from radae_tx's complex
// IQ output before it's sent to the radio (see rade-bridge.js's own
// txGain doc comment) — a knob for the "little or no TX power in RADE
// mode" symptom, since nothing here has been checked against a real
// signal/power meter. Defaults to 4, not 1 (i.e. not just trusting
// radae_tx's own unmodified output level) — a remote station reported
// only ~20% modulation at the full-scale-but-no-extra-gain level this
// bridge otherwise sends (see docs/ui-notes.md's "Real bug found" note),
// so 4 is a real-world-informed correction, deliberately short of the
// 5x a literal "scale 20% up to 100%" calculation would suggest, to
// leave some headroom against clipping the OFDM waveform's peaks (which
// typically run hotter than its average/ALC-read level). Set
// RADE_TX_GAIN explicitly to override — higher if drive still reads low
// on your own radio/audio chain, lower (down to below 1) if it now
// clips/distorts instead.
const RADE_TX_GAIN = (() => {
  const parsed = parseFloat(process.env.RADE_TX_GAIN);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 4;
})();

const STATIC_DIR = process.env.STATIC_DIR || path.join(__dirname, '../client');

// Scope is opt-in: it adds continuous CI-V bus traffic once enabled
// (5-10Hz per Icom's own docs), and real-world reliability varies by
// radio/firmware/baud-rate — confirm with test/manual-scope-test.js
// before enabling this for real use. See docs/civ-notes.md.
const SCOPE_ENABLED = /^(1|true)$/i.test(process.env.CIV_SCOPE_ENABLED || '');

// Best-effort: forces the radio's own internal "AF output level to
// ACC/USB" and "MOD input level from USB" CI-V settings to maximum (255)
// once at startup — see maximizeUsbAudioLevelsOnRadio() below and
// docs/civ-notes.md. Distinct from (and in addition to) AudioBridge's
// own ALSA-side `amixer` maximization (docs/audio-notes.md): that one
// maximizes the Linux-side USB codec controls; this maximizes the
// radio's own internal level for the same signal path. Set to "0"/
// "false" to skip this and leave the radio's levels as found.
const CIV_MAXIMIZE_USB_LEVELS = !/^(0|false)$/i.test(process.env.CIV_MAXIMIZE_USB_LEVELS || '1');

// TX Adjust (digital-drive) attenuation floor, in dB. The slider and the
// SET_DIGITAL_TX_GAIN validation run from 0 down to this. Attenuation-only,
// so it must be negative; default -50, clamped to [-120, -1]. See
// audio-bridge.js#writeGenerated and ws-server.js (SET_DIGITAL_TX_GAIN).
const DIGITAL_TX_GAIN_MIN_DB = (() => {
  const raw = process.env.DIGITAL_TX_GAIN_MIN_DB;
  if (raw == null || raw === '') return -50;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n)) return -50;
  return Math.max(-120, Math.min(-1, n));
})();

// TLS is optional but strongly recommended: without it, microphone access
// (getUserMedia) is unavailable in the browser entirely on any origin
// other than localhost, which breaks PTT/TX audio when accessed over the
// LAN by IP/hostname. See docs/pwa-notes.md for cert generation options.
const TLS_CERT_PATH = process.env.TLS_CERT_PATH;
const TLS_KEY_PATH = process.env.TLS_KEY_PATH;

// WebSocket connections are only accepted from this server's own page
// (the browser's Origin must match the Host it connected to), so another
// web site open in an operator's browser can't reach the radio. Behind a
// reverse proxy that changes the Host header, list the public origin(s)
// here, comma-separated, e.g. "https://radio.example.net".
const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);

// Login through a proxy on this Pi, such as oauth2-proxy (login-proxy.js).
// Off unless LOGIN_PROXY is on/true/yes/1: PiRO works with no login. When
// on, the login is mandatory: PiRO listens on loopback only and refuses any
// request without a signed-in user from the proxy.
const LOGIN_PROXY = /^(1|true|on|yes)$/i.test((process.env.LOGIN_PROXY || '').trim());

// The address the web server listens on. Unset: every address the Pi has,
// or 127.0.0.1 with LOGIN_PROXY on (which allows nothing else).
const WS_HOST = (process.env.WS_HOST || '').trim() || (LOGIN_PROXY ? '127.0.0.1' : null);

// Idle logout, with LOGIN_PROXY only: after this many minutes with no tap,
// click or key in a browser, it closes its connection and goes to
// IDLE_LOGOUT_URL (the proxy's sign-out). 60 unless set; 1 to 1440, or
// 0/off for none.
const IDLE_LOGOUT_MINUTES = (() => {
  const raw = (process.env.IDLE_LOGOUT_MINUTES || '').trim();
  if (!LOGIN_PROXY) {
    if (raw && !/^(0|off)$/i.test(raw)) console.warn('IDLE_LOGOUT_MINUTES ignored: it needs LOGIN_PROXY on.');
    return 0;
  }
  if (!raw) return 60;
  if (/^off$/i.test(raw)) return 0;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) {
    console.warn(`IDLE_LOGOUT_MINUTES="${raw}" is not a number of minutes; using 60.`);
    return 60;
  }
  return Math.min(1440, n);
})();
// RF waterfall colours: the raw scope sample values at S9 and S9+60 dB
// (SCOPE_S9_LEVEL, SCOPE_TOP_LEVEL). See scope-levels.js.
const SCOPE_LEVELS = parseScopeLevels(process.env);

const IDLE_LOGOUT_URL = (() => {
  const raw = (process.env.IDLE_LOGOUT_URL || '').trim();
  if (!raw) return '/oauth2/sign_out?rd=%2Flogged-out.html';
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  console.warn(`IDLE_LOGOUT_URL ignored: it must start with / or http(s)://. Got: ${raw}`);
  return '/oauth2/sign_out?rd=%2Flogged-out.html';
})();

let civ;
let controlServer;
let audioBridge;
let scopeBridge;
let cwDecoderBridge;
let rttyDecoderBridge;
let ft8Bridge;
let ttyBridge;
let cwTxBridge;
let cwPaddleBridge;
let jttyDecoderBridge;
let oliviaDecoderBridge;
let hellDecoderBridge;
let sstvDecoderBridge;
let sstvTxBridge;
let wsprBridge;
let faxDecoderBridge;
let easypalDecoderBridge;
let easypalTxBridge;
let varaBridge;
let js8Bridge;
let sttBridge;
let bandConditions;
let radeBridge;
let freeDvReporterBridge;
let rigctlServer;
let icomLanServer;

/**
 * Best-effort: forces the radio's own "AF output level to ACC/USB"
 * (CI-V 1A 05 00 60) and "MOD input level from USB" (1A 05 00 65) to
 * maximum (255) once at startup, then reads each back to confirm and log
 * what the radio actually reports — see CivDriver#setAfOutputLevelUsb()/
 * setModInputLevelUsb() for the full byte-layout reasoning. Given
 * directly by the operator from a real IC-7300 (address and a worked
 * "set to max" example), same as DATA MODE's address was before it —
 * see docs/civ-notes.md.
 *
 * Same rationale as AudioBridge's own ALSA-side `amixer` maximization
 * (docs/audio-notes.md), applied to the other half of the same audio
 * path: a predictable, repeatable level rather than whatever a previous
 * session or the radio's own power-on default happened to leave these
 * at. Deliberately best-effort and non-fatal — an older
 * firmware/model that doesn't support this parameter, or any other CI-V
 * error, is logged and otherwise ignored rather than blocking server
 * startup, the same tolerance the ALSA-side equivalent already has.
 */
async function maximizeUsbAudioLevelsOnRadio(civ) {
  try {
    await civ.setAfOutputLevelUsb(255);
    const afLevel = await civ.getAfOutputLevelUsb();
    console.log(`[civ] AF output level to ACC/USB set to max (radio now reports: ${afLevel}/255)`);
  } catch (err) {
    console.log(`[civ] Could not set AF output level to ACC/USB (ignored): ${err.message}`);
  }

  try {
    await civ.setModInputLevelUsb(255);
    const modLevel = await civ.getModInputLevelUsb();
    console.log(`[civ] MOD input level from USB set to max (radio now reports: ${modLevel}/255)`);
  } catch (err) {
    console.log(`[civ] Could not set MOD input level from USB (ignored): ${err.message}`);
  }
}

async function main() {
  if (!['usb', 'lan'].includes(CIV_CONNECTION)) throw new Error('CIV_CONNECTION must be usb or lan');
  // With LOGIN_PROXY on, a setting that leaves a way round the login stops
  // PiRO here, before it touches the radio or opens a port.
  const loginErrors = loginConfigErrors({ loginProxy: LOGIN_PROXY, wsHost: WS_HOST, rigctlPort: RIGCTL_PORT, rigctlHost: RIGCTL_HOST });
  if (loginErrors.length) throw new Error(`Login settings: ${loginErrors.join(' ')}`);
  const lan = CIV_CONNECTION === 'lan';
  const radioAddr = RADIO_MODEL ? KNOWN_RADIO_ADDR[RADIO_MODEL] : undefined;
  civ = lan ? createLanRadio() : new CivDriver({ path: SERIAL_PATH, radioAddr, baudRate: CIV_BAUD_RATE, keyLine: CW_KEY_LINE || undefined });

  civ.on('error', (err) => console.error('[civ error]', err.message));
  // Only after a timeout: the radio answered too late, and the answer was dropped.
  civ.on('stale-reply', (f) => console.warn(`[civ] Dropped a late ${f.cmd === 0xfb ? 'OK' : 'NG'} from the radio (a request had already timed out).`));
  // The radio's USB went away (power-cycled, cable pulled, USB reset).
  // The port isn't reopened here: the radio's USB sound card goes and
  // comes back with it, so the whole service is restarted instead. Exit
  // non-zero so systemd (Restart=on-failure) starts it again; while the
  // radio is still away, each start fails at civ.open() and is retried.
  civ.on('close', () => {
    if (shuttingDown) return;
    console.error(lan ? '[civ] LAN radio link lost. Exiting so the service restarts.'
      : `[civ] The serial port ${SERIAL_PATH} closed unexpectedly (radio off or USB unplugged?). Exiting so the service restarts.`);
    shutdown(lan ? 'LAN link lost' : 'serial port closed', 1);
  });

  await civ.open();
  console.log(lan ? 'Icom LAN radio connected (48 kHz mono PCM)'
    : `CI-V port open: ${SERIAL_PATH} at ${civ.baudRate} baud`);

  if (!civ.radioAddr) {
    console.log('No radio address configured; attempting auto-detect...');
    const addr = await civ.detectRadioAddress();
    console.log(`Detected radio at CI-V address 0x${addr.toString(16)}`);
  } else {
    console.log(`Using configured radio address 0x${civ.radioAddr.toString(16)}`);
  }

  if (!lan && RADIO_MODEL === 'IC-7300MK2') {
    await civ.identifyModel().catch((err) => console.warn('[civ] RX-ANT unavailable:', err.message));
  }

  if (lan) {
    console.log('USB audio level setup skipped for LAN.');
    if (civ.timeoutWarning) console.warn(`[lan] ${civ.timeoutWarning}`);
    if (CW_KEY_LINE) console.warn('[lan] CW_KEY_LINE is USB-only; the LAN paddle uses CI-V PTT.');
  } else if (CIV_MAXIMIZE_USB_LEVELS) {
    await maximizeUsbAudioLevelsOnRadio(civ);
  } else {
    console.log('CIV_MAXIMIZE_USB_LEVELS=0; leaving the radio\'s own USB audio levels as found.');
  }

  let tls = null;
  if (TLS_CERT_PATH && TLS_KEY_PATH) {
    tls = {
      cert: fs.readFileSync(TLS_CERT_PATH),
      key: fs.readFileSync(TLS_KEY_PATH),
    };
  } else if (TLS_CERT_PATH || TLS_KEY_PATH) {
    throw new Error('Both TLS_CERT_PATH and TLS_KEY_PATH must be set together (only one was provided)');
  }

  controlServer = new ControlServer({
    civ,
    port: WS_PORT,
    host: WS_HOST,
    requireLogin: LOGIN_PROXY,
    staticDir: STATIC_DIR,
    tls,
    screenTitle: SCREEN_TITLE,
    appVersion: APP_VERSION,
    stationCallsign: STATION_CALLSIGN,
    stationGrid: STATION_GRID,
    rnnoiseLevelCount: RNNOISE_LEVEL_COUNT,
    sourceCodeUrl: SOURCE_CODE_URL,
    allowedOrigins: ALLOWED_ORIGINS,
    digitalTxGainMinDb: DIGITAL_TX_GAIN_MIN_DB,
    idleLogout: { minutes: IDLE_LOGOUT_MINUTES, url: IDLE_LOGOUT_URL },
    scopeLevels: SCOPE_LEVELS,
  });
  if (lan) {
    controlServer.on('client-connected', (ws) => {
      if (civ.timeoutWarning) controlServer.sendJsonEvent(ws, EVENT.RIG_ERROR, { message: civ.timeoutWarning });
    });
    civ.on('timeout-warning', (message) => {
      if (message) controlServer.broadcastJsonEvent(EVENT.RIG_ERROR, { message });
    });
  }
  if (ALLOWED_ORIGINS.length) console.log(`WebSocket connections also allowed from: ${ALLOWED_ORIGINS.join(', ')}`);
  const boundPort = await controlServer.listen();
  const scheme = tls ? 'https' : 'http';
  const shownHost = WS_HOST ? (WS_HOST.includes(':') ? `[${WS_HOST}]` : WS_HOST) : '0.0.0.0';
  console.log(`Control server listening on ${scheme}://${shownHost}:${boundPort}`);
  if (LOGIN_PROXY) {
    console.log('LOGIN_PROXY on: every request needs a signed-in user from the login proxy on this Pi.');
    console.log(IDLE_LOGOUT_MINUTES ? `Idle logout after ${IDLE_LOGOUT_MINUTES} min, to ${IDLE_LOGOUT_URL}` : 'Idle logout off.');
  }
  console.log(`Serving PWA app shell from ${STATIC_DIR}`);
  if (!tls) {
    console.log(
      'TLS not configured (TLS_CERT_PATH/TLS_KEY_PATH unset) — microphone access will not ' +
        'work over the LAN except from localhost. See docs/pwa-notes.md.'
    );
  }

  // FreeDV Reporter has no dependency on AudioBridge — unlike RADE, it
  // doesn't touch audio at all, just the FreeDV chip's armed/variant
  // state, PTT, and frequency (all available regardless of whether this
  // server instance even has AUDIO_RX_DEVICE configured) — see
  // src/server/freedv-reporter.js.
  if (FREEDV_REPORTER_ENABLED) {
    freeDvReporterBridge = new FreeDvReporterBridge({
      controlServer,
      callsign: STATION_CALLSIGN,
      gridSquare: STATION_GRID,
      // Reported verbatim as this station's client version — set to
      // match this project's own naming ("PiRO", see SCREEN_TITLE's
      // default) plus the FreeDV protocol/waveform version it's
      // interoperable with, per explicit request, rather than this
      // project's own package.json version (which FreeDV Reporter has no
      // reason to recognize).
      version: 'PiRO - FreeDV 2.4.0',
      radeVersion: RADE_VERSION,
      host: FREEDV_REPORTER_HOST,
    });
    freeDvReporterBridge.start();
    if (STATION_CALLSIGN && STATION_GRID) {
      console.log('FreeDV Reporter ready (reports to qso.freedv.org while the FreeDV chip is armed).');
    } else {
      console.log(
        'FreeDV Reporter enabled but STATION_CALLSIGN/STATION_GRID are not both set; reporting stays a no-op until they are.'
      );
    }
  } else {
    console.log('FREEDV_REPORTER_ENABLED=0; FreeDV Reporter disabled.');
  }

  if (lan || AUDIO_RX_DEVICE) {
    audioBridge = new AudioBridge({
      controlServer,
      // Only ever used to pick which HamNoise model (CW vs. voice) is
      // loaded when the operator arms the "HamNoise" button — see
      // audio-bridge.js's own class doc comment and
      // _handleCivModeChange(). AudioBridge has no other use for `civ`.
      civ,
      rxDevice: AUDIO_RX_DEVICE,
      txDevice: AUDIO_TX_DEVICE,
      ...(lan ? { capture: civ.capture, playback: civ.playback, maximizeVolumeOnStart: false } : {}),
      txEcho: TX_AUDIO_ECHO,
      sampleRate: AUDIO_SAMPLE_RATE,
      channels: AUDIO_CHANNELS,
      opusBitrate: AUDIO_OPUS_BITRATE,
      rnnoiseBin: RNNOISE_BIN,
      rnnoiseWetLevels: RNNOISE_WET_LEVELS,
      hamnoiseQuality: HAMNOISE_QUALITY,
    });
    await audioBridge.start();
    controlServer.setAudioInfo({
      enabled: true,
      sampleRate: AUDIO_SAMPLE_RATE,
      channels: AUDIO_CHANNELS,
      codecs: ['pcm', ...audioBridge.compressedCodecs], // what a browser may ask for (REQUEST.SET_AUDIO_CODEC)
      opusBitrate: AUDIO_OPUS_BITRATE,
    });
    console.log(
      `Audio bridge started (rx: ${AUDIO_RX_DEVICE}, tx: ${AUDIO_TX_DEVICE}, ` +
        `${AUDIO_SAMPLE_RATE}Hz, ${AUDIO_CHANNELS}ch, compressed: ${audioBridge.compressedCodecs.join("/") || "none"}, ` +
        `HamNoise quality: ${HAMNOISE_QUALITY})`
    );

    // CW decoding is a hard dependency on RX audio being configured
    // (it decodes from the same PCM stream audio playback uses), so it
    // only ever exists alongside an AudioBridge — no separate env var,
    // it self-activates automatically based on mode (CW) and PTT state,
    // per how it was actually requested. See docs/civ-notes.md and
    // docs/ui-notes.md.
    cwDecoderBridge = new CwDecoderBridge({ civ, controlServer, audioBridge });
    await cwDecoderBridge.start();
    console.log('CW decoder ready (activates automatically when mode is CW and not transmitting).');

    // RTTY decoding mirrors CW's own wiring exactly (same hard
    // dependency on AudioBridge, same automatic mode/PTT-driven
    // activation, no separate env var) — see rtty-decoder-bridge.js and
    // rtty-decoder.js for what's actually different (fixed 45.45 baud /
    // 170Hz-shift Baudot demod instead of adaptive Morse timing).
    rttyDecoderBridge = new RttyDecoderBridge({ civ, controlServer, audioBridge });
    await rttyDecoderBridge.start();
    console.log('RTTY decoder ready (activates automatically when mode is RTTY and not transmitting).');

    // FT8 RX/TX is likewise a hard dependency on AudioBridge (RX decode
    // reads the same PCM stream; TX playback reuses the same audio-out
    // path PTT/voice/CW paddle already use) — no separate env var.
    // Unlike CW, it doesn't self-activate from CI-V mode (the radio has
    // no native "FT8" mode; operators run it on USB — see
    // docs/ui-notes.md), so it stays idle until the client's FT8 panel
    // explicitly arms it via SET_FT8_ACTIVE.
    ft8Bridge = new Ft8Bridge({ civ, controlServer, audioBridge, autoCqRepeats: FT8_AUTO_CQ_REPEATS });
    ft8Bridge.start();
    console.log('FT8 bridge ready (RX decoding activates when a client opens the FT8 panel).');

    // RTTY and JTTY transmit (the client's "Send" button in those modes).
    // Same hard dependency on AudioBridge as FT8 (it plays synthesized audio
    // out through the same path), but not slotted: a transmission starts
    // as soon as it is requested. JTTY_TX_FREQ_HZ optionally moves JTTY's
    // lowest-tone audio frequency (default 1450 Hz); a client request can
    // override it per message. See audio/tty-bridge.js.
    // OLIVIA_FREQ_HZ sets Olivia's default audio centre frequency (1500 Hz),
    // for both transmit and receive, until a client picks another.
    const oliviaFreqHz = clampOliviaCentre(process.env.OLIVIA_FREQ_HZ ?? 1500);
    controlServer.state.oliviaCentreHz = oliviaFreqHz;
    // HELL_TONE_HZ likewise sets Feld-Hell's default audio tone (1000 Hz,
    // the tone the band frequencies in the client assume).
    const hellToneHz = clampHellTone(Number(process.env.HELL_TONE_HZ ?? 1000) || 1000);
    controlServer.state.hellToneHz = hellToneHz;
    ttyBridge = new TtyBridge({
      controlServer,
      audioBridge,
      jttyFreqHz: process.env.JTTY_TX_FREQ_HZ ? Number(process.env.JTTY_TX_FREQ_HZ) : undefined,
      oliviaFreqHz,
      hellToneHz,
    });
    ttyBridge.start();
    console.log('RTTY/JTTY/Olivia/Feld-Hell transmit ready (Send button in those modes).');

    // JTTY receive: decodes in a worker thread while the client has JTTY
    // selected. JTTY_RX_LOW_HZ / JTTY_RX_HIGH_HZ set the audio band searched
    // for signals (default 200-2900 Hz, the whole passband). See server/jtty-decoder-bridge.js.
    jttyDecoderBridge = new JttyDecoderBridge({
      controlServer,
      audioBridge,
      quality: process.env.JTTY_RX_QUALITY || undefined,
      lowHz: process.env.JTTY_RX_LOW_HZ ? Number(process.env.JTTY_RX_LOW_HZ) : undefined,
      highHz: process.env.JTTY_RX_HIGH_HZ ? Number(process.env.JTTY_RX_HIGH_HZ) : undefined,
    });
    jttyDecoderBridge.start();
    console.log('JTTY receive ready (decodes while JTTY is selected).');

    // Olivia 8/250 receive: decodes in a worker thread while the client has
    // Olivia selected, +/-125 Hz around the chosen centre frequency.
    // OLIVIA_SQUELCH=off turns off PiRO's junk filtering and behaves exactly
    // like fldigi with its squelch off. See server/olivia-decoder-bridge.js.
    oliviaDecoderBridge = new OliviaDecoderBridge({
      controlServer,
      audioBridge,
      squelch: !/^(0|false|off|no)$/i.test(process.env.OLIVIA_SQUELCH || 'on'),
    });
    oliviaDecoderBridge.start();
    console.log('Olivia receive ready (decodes while Olivia is selected).');

    // Feld-Hell receive: paints the received tone as a scrolling picture
    // while the client has Feld-Hell selected (no text decoding; the
    // operator reads it). Cheap enough to run on the main thread. See
    // server/hell-decoder-bridge.js.
    hellDecoderBridge = new HellDecoderBridge({ controlServer, audioBridge });
    hellDecoderBridge.start();
    console.log('Feld-Hell receive ready (paints while Feld-Hell is selected).');

    // SSTV receive (after slowrx): a worker thread decodes while the client
    // has SSTV selected; pictures go to the browser as they arrive.
    // SSTV_SAVE_DIR, if set, also saves every picture there as a PNG.
    sstvDecoderBridge = new SstvDecoderBridge({ controlServer, audioBridge, saveDir: process.env.SSTV_SAVE_DIR || undefined });
    sstvDecoderBridge.start();

    // SSTV transmit: SSTV_TX_MODE picks the mode (a mode id from
    // audio/sstv-modes.js, Scottie 1 "S1" by default); the FSK ID and CW ID
    // use STATION_CALLSIGN (SSTV_FSK_ID=off / SSTV_CW_ID=off leave them
    // out); SSTV_TX_POWER_W, if set, is the TX power while sending (put back
    // afterwards). See server/sstv-tx-bridge.js.
    let sstvTxMode = (process.env.SSTV_TX_MODE || DEFAULT_SSTV_TX_MODE).trim().toUpperCase();
    if (!SSTV_MODES[sstvTxMode]) {
      console.warn(`SSTV_TX_MODE "${process.env.SSTV_TX_MODE}" is not a known mode (${Object.keys(SSTV_MODES).join(', ')}); using ${DEFAULT_SSTV_TX_MODE}.`);
      sstvTxMode = DEFAULT_SSTV_TX_MODE;
    }
    const off = (v) => /^(0|false|off|no)$/i.test(v || '');
    sstvTxBridge = new SstvTxBridge({
      controlServer,
      audioBridge,
      mode: sstvTxMode,
      callsign: STATION_CALLSIGN || '',
      fskId: !off(process.env.SSTV_FSK_ID),
      cwId: !off(process.env.SSTV_CW_ID),
      txPowerW: process.env.SSTV_TX_POWER_W ? Number(process.env.SSTV_TX_POWER_W) : undefined,
    });
    sstvTxBridge.start();
    console.log(`SSTV transmit ready (${SSTV_MODES[sstvTxMode].name}).`);
    console.log(`SSTV receive ready (decodes while SSTV is selected${process.env.SSTV_SAVE_DIR ? `; saving pictures to ${process.env.SSTV_SAVE_DIR}` : ''}).`);

    // Radiofax receive (the Image button's second choice): VMC/VMW weather
    // charts. FAX_SAVE_DIR, if set, also saves each chart there as a PNG.
    // See server/fax-decoder-bridge.js.
    faxDecoderBridge = new FaxDecoderBridge({
      controlServer,
      audioBridge,
      saveDir: process.env.FAX_SAVE_DIR || undefined,
      stateFile: process.env.FAX_STATE_FILE || undefined, // the measured clock error, kept across restarts
      // Radiofax turns the radio's NR and auto notch off and selects FIL1, and puts them back after
      setUpRadio: !/^(0|false|off)$/i.test(process.env.FAX_RADIO_SETUP || ''),
      // mend noise damage (crash-hit lines, speckle) when a chart ends
      cleanUp: !/^(0|false|off)$/i.test(process.env.FAX_CLEANUP || ''),
    });
    faxDecoderBridge.start();
    console.log(`Radiofax receive ready${process.env.FAX_SAVE_DIR ? ` (saving charts to ${process.env.FAX_SAVE_DIR})` : ''}.`);

    // EasyPal (HamDRM digital SSTV) receive, the Image button's second
    // choice. EASYPAL_SAVE_DIR, if set, also saves each received file there
    // as it was sent. Like Radiofax it turns the radio's NR and auto notch
    // off and selects FIL1 (EASYPAL_RADIO_SETUP=off leaves them). See
    // server/easypal-decoder-bridge.js.
    easypalDecoderBridge = new EasypalDecoderBridge({
      controlServer,
      audioBridge,
      saveDir: process.env.EASYPAL_SAVE_DIR || undefined,
      setUpRadio: !/^(0|false|off)$/i.test(process.env.EASYPAL_RADIO_SETUP || ''),
    });
    easypalDecoderBridge.start();
    console.log(`EasyPal receive ready${process.env.EASYPAL_SAVE_DIR ? ` (saving files to ${process.env.EASYPAL_SAVE_DIR})` : ''}.`);

    // EasyPal transmit, with fixed settings like SSTV_TX_MODE:
    // EASYPAL_TX_MODE (A, B or E), EASYPAL_TX_BANDWIDTH (2.3 or 2.5 kHz),
    // EASYPAL_TX_QAM (4, 16 or 64), EASYPAL_TX_PROTECTION (high or normal),
    // EASYPAL_TX_INTERLEAVE (short or long), EASYPAL_TX_RS (off, rs1-rs4)
    // and EASYPAL_TX_SECONDS, the longest a picture may take (90 by
    // default). The callsign is STATION_CALLSIGN. EASYPAL_TX_POWER_W, if
    // set, is the TX power while sending. See server/easypal-tx-bridge.js.
    {
      const cfg = easypalTxConfig(process.env, STATION_CALLSIGN || '');
      for (const w of cfg.warnings) console.warn(w);
      easypalTxBridge = new EasypalTxBridge({
        controlServer,
        audioBridge,
        settings: cfg.settings,
        rsType: cfg.rsType,
        seconds: cfg.seconds,
        callsign: STATION_CALLSIGN || '',
        txPowerW: process.env.EASYPAL_TX_POWER_W ? Number(process.env.EASYPAL_TX_POWER_W) : undefined,
      });
      easypalTxBridge.start();
      const t = controlServer.state.easypalTx;
      console.log(`EasyPal transmit ready (mode ${t.mode}, ${t.bandwidth} kHz, ${t.qam}-QAM, ${t.protection} protection, ${t.interleave} interleave, ${t.rs || 'no RS'}, up to ${t.seconds} s).`);
    }

    // VARA chat (the TTY button's VARA): Xara's VARA HF modem, compiled to
    // WebAssembly, run in a worker while a browser has VARA selected. It
    // needs STATION_CALLSIGN and 48 kHz audio. VARA_BW is the bandwidth
    // (500, the VarAC/VARA Chat calling width, 2300 or 2750);
    // VARA_AUDIO_LATENCY_MS is how far the transmit audio lags what is
    // written to the sound card (500 by default, aplay's usual buffer).
    // See server/vara-bridge.js.
    {
      const cfg = varaConfig(process.env);
      for (const w of cfg.warnings) console.warn(w);
      // PSK Spot reports share the FT8 bridge's PSK Reporter client (one sender, one 5-minute batch).
      // VARA_NAME and VARA_QTH (and STATION_GRID as the locator) go to the
      // other station after the opening report, as VarAC's profile does.
      const profile = { name: process.env.VARA_NAME, qth: process.env.VARA_QTH, loc: STATION_GRID };
      varaBridge = new VaraBridge({ controlServer, audioBridge, callsign: STATION_CALLSIGN || '', bw: cfg.bw, latencyMs: cfg.latencyMs, pskReporter: ft8Bridge.pskReporter, profile });
      varaBridge.start();
      console.log(varaBridge.unavailable ? `VARA chat unavailable: ${varaBridge.unavailable}` : `VARA chat ready (${cfg.bw} Hz; runs while VARA is selected).`);
    }

    // JS8 (the TTY button's JS8; JS8Call's Normal speed): decodes each
    // 15-second slot in a worker while a browser has JS8 selected, and
    // sends what the operator types, one frame a slot. Transmitting needs
    // STATION_CALLSIGN; CQ sends STATION_GRID's first 4 characters. Frames
    // start 0.5 s into the slot, allowing VARA_AUDIO_LATENCY_MS for the
    // sound card. PSK Spot shares the FT8 bridge's client. See server/js8-bridge.js.
    {
      const { latencyMs } = varaConfig(process.env);
      js8Bridge = new Js8Bridge({ controlServer, audioBridge, callsign: STATION_CALLSIGN || '', grid: STATION_GRID || '', latencyMs, pskReporter: ft8Bridge.pskReporter });
      js8Bridge.start();
      console.log(js8Bridge.unavailable ? `JS8 unavailable: ${js8Bridge.unavailable}` : 'JS8 ready (decodes while JS8 is selected).');
    }

    // Speech-to-text copy aid (the "STT" checkbox): whisper.cpp's
    // whisper-server, started here from STT_WHISPER_SERVER and STT_MODEL
    // while STT is ticked, or one already running at STT_URL; or Deepgram
    // in the cloud (STT_ENGINE=deepgram, DEEPGRAM_API_KEY). See
    // server/stt-bridge.js.
    {
      const cfg = sttConfig(process.env);
      for (const w of cfg.warnings) console.warn(w);
      sttBridge = new SttBridge({ controlServer, audioBridge, config: cfg });
      sttBridge.start();
      console.log(sttBridge.unavailable ? `Speech-to-text unavailable: ${sttBridge.unavailable}` : `Speech-to-text ready (${sttBridge.engine === 'deepgram' ? `Deepgram ${cfg.deepgram.model}, ${cfg.deepgram.keyterms.length} keyterms` : sttBridge.local ? `whisper-server with ${cfg.model}` : cfg.url}; runs while STT is ticked).`);
    }

    // WSPR receive and transmit (the third choice of the DIGI button).
    // WSPR_GRID is the Maidenhead locator sent and reported (defaults to
    // STATION_GRID); spots go to wsprnet.org unless WSPR_UPLOAD=off;
    // WSPR_UNATTENDED=on receives on its own 10 minutes after the last
    // browser leaves, changing band every slot unless WSPR_BAND_CYCLE=off.
    // See server/wspr-bridge.js.
    const wsprGrid = (process.env.WSPR_GRID || STATION_GRID || '').trim().toUpperCase();
    if (wsprGrid && !/^[A-R]{2}[0-9]{2}([A-X]{2})?$/.test(wsprGrid)) {
      console.warn(`WSPR_GRID "${wsprGrid}" is not a Maidenhead locator like QF22 or QF22LB; WSPR will receive but not transmit or upload.`);
    }
    // WSPR_SKIP_BANDS leaves bands out of that cycle ("160m,6m");
    // WSPR_BAND_MINUTES is the time on each band (6, in whole 2-minute slots).
    const wsprSkip = parseBandList(process.env.WSPR_SKIP_BANDS);
    if (wsprSkip.unknown.length) console.warn(`WSPR_SKIP_BANDS: no WSPR band called ${wsprSkip.unknown.join(', ')} (bands: ${Object.keys(WSPR_DIAL_HZ).join(' ')}).`);
    let wsprBandMinutes = Number(process.env.WSPR_BAND_MINUTES ?? 6);
    if (!(wsprBandMinutes >= 2)) {
      console.warn(`WSPR_BAND_MINUTES "${process.env.WSPR_BAND_MINUTES}" must be 2 or more; using 6.`);
      wsprBandMinutes = 6;
    } else if (wsprBandMinutes % 2) {
      console.warn(`WSPR_BAND_MINUTES ${wsprBandMinutes} is not a whole number of 2-minute slots; using ${Math.round(wsprBandMinutes / 2) * 2}.`);
    }
    wsprBridge = new WsprBridge({
      controlServer,
      audioBridge,
      callsign: STATION_CALLSIGN || '',
      grid: wsprGrid,
      upload: !off(process.env.WSPR_UPLOAD),
      unattended: /^(1|true|on|yes)$/i.test(process.env.WSPR_UNATTENDED || ''),
      bandCycle: !off(process.env.WSPR_BAND_CYCLE),
      skipBands: wsprSkip.bands,
      bandMinutes: wsprBandMinutes,
      version: `PiRO-v${APP_VERSION}`,
    });
    wsprBridge.start();
    console.log(
      `WSPR ready (grid ${wsprGrid || 'not set'}; wsprnet.org upload ${wsprBridge.status.upload ? 'on' : 'off'}; ` +
        `unattended receive ${wsprBridge.unattendedEnabled ? `on, band cycle ${wsprBridge.bandCycle ? `every ${wsprBridge.bandSlots * 2} min: ${wsprBridge.cycleBands.join(' ')}` : 'off'}` : 'off'}).`
    );

    // RADE (FreeDV's neural-vocoder mode) is likewise a hard dependency
    // on AudioBridge — same reasoning as FT8 immediately above, since
    // it's also not a real CI-V mode. Unlike FT8, this doesn't decode
    // anything until the compiled rade_c binaries are actually reachable
    // on PATH (or via RADE_*_BIN, see above) — if they're missing, the
    // pipeline just fails to spawn and reports an audio-error the first
    // time it's actually used, rather than failing server startup over an
    // optional feature. See docs/ui-notes.md for install instructions and
    // this feature's "genuinely unverified" caveat.
    radeBridge = new RadeBridge({
      controlServer,
      audioBridge,
      txBin: RADE_TX_BIN,
      rxBin: RADE_RX_BIN,
      lpcnetBin: LPCNET_DEMO_BIN,
      radeVersion: RADE_VERSION,
      txGain: RADE_TX_GAIN,
    });
    radeBridge.start();
    if (sttBridge) sttBridge.radeBridge = radeBridge; // STT hears FreeDV's decoded speech
    console.log(
      `RADE bridge ready (RADE ${RADE_VERSION}; activates when a client's FreeDV mode is set to the ` +
        'RADE variant — 700E has no codec wired up, see docs/ui-notes.md).'
    );
  } else {
    console.log(
      'AUDIO_RX_DEVICE not set; audio pipeline disabled. ' +
        'Set it to e.g. AUDIO_RX_DEVICE=plughw:1,0 to enable (see `arecord -l` on the Pi).'
    );
  }

  // "Current conditions" (the link above the band buttons): WSPR spots
  // heard here, and those of WSPR reporters around the site's grid
  // (wsprnet.org's spots via wspr.live). Needs a grid; works without audio
  // for the local-area column. See server/band-conditions.js.
  bandConditions = new BandConditions({ controlServer, grid: (process.env.WSPR_GRID || STATION_GRID || '').trim() });
  bandConditions.start();
  controlServer.bandConditions = bandConditions;

  // CW text: the radio's own keyer does the sending, so no audio is needed.
  cwTxBridge = new CwTxBridge({ controlServer });
  cwTxBridge.start();
  console.log('CW text sending ready (the Send button in CW mode).');
  controlServer.cwTxBusy = () => cwTxBridge.transmitting;

  const paddleKeyLine = lan ? null : CW_KEY_LINE;
  cwPaddleBridge = new CwPaddleBridge({ controlServer, keyLine: paddleKeyLine, delayMs: CW_PADDLE_DELAY_MS });
  cwPaddleBridge.start();
  console.log(
    paddleKeyLine
      ? `CW paddle ready: keys with the serial port's ${paddleKeyLine.toUpperCase()} line (the radio's USB Keying (CW) must be ${paddleKeyLine.toUpperCase()}), ${CW_PADDLE_DELAY_MS} ms behind.`
      : `CW paddle ready: keys with CI-V PTT, ${CW_PADDLE_DELAY_MS} ms behind${lan ? '.' : ' (set CW_KEY_LINE for more exact timing).'}`
  );

  if (SCOPE_ENABLED) {
    scopeBridge = new ScopeBridge({ civ, controlServer });
    // enabled flips to true in ScopeBridge once scope frames actually flow --
    // including when the watchdog brings the scope up after the radio was off
    // at startup, so a startup during a radio outage is no longer a dead end
    // (it used to stay 'disabled for this session'). start() arms the watchdog
    // and never throws on an initial-enable failure.
    controlServer.setScopeInfo({ enabled: false });
    await scopeBridge.start();
    console.log('Scope bridge started; output is (re)enabled automatically whenever the radio responds.');
  } else {
    controlServer.setScopeInfo({ enabled: false });
    console.log('CIV_SCOPE_ENABLED not set; spectrum scope disabled.');
  }

  if (RIGCTL_PORT) {
    rigctlServer = new RigctlServer({ controlServer, port: RIGCTL_PORT, host: RIGCTL_HOST, allowPtt: RIGCTL_PTT, version: `PiRO v${APP_VERSION}` });
    try {
      await rigctlServer.start();
      console.log(
        `Hamlib-style control port (rigctl) on ${RIGCTL_HOST}:${RIGCTL_PORT}; ` +
          (RIGCTL_PTT ? 'programs may key the radio (RIGCTL_PTT).' : 'programs can\'t key the radio (set RIGCTL_PTT=true to allow).')
      );
      if (RIGCTL_PTT && !['127.0.0.1', 'localhost', '::1'].includes(RIGCTL_HOST)) {
        console.warn('[rigctl] RIGCTL_PTT is on and the port is open to other computers: anything on your network can key the radio.');
      }
    } catch (err) {
      console.error(`[rigctl] Could not listen on ${RIGCTL_HOST}:${RIGCTL_PORT}: ${err.message}. The rigctl port is off.`);
      rigctlServer = null;
    }
  }

  if (CIV_SILENT_RESTART_MINUTES) {
    watchRadio({
      civ,
      minutes: CIV_SILENT_RESTART_MINUTES,
      giveUp: () => {
        console.error(`[civ] The radio has not answered for ${CIV_SILENT_RESTART_MINUTES} min; exiting so systemd restarts PiRO (CIV_SILENT_RESTART_MINUTES).`);
        shutdown('radio not answering', 1);
      },
    });
  }

  if (ICOM_SERVER_PORT) {
    try {
      icomLanServer = new IcomLanServer({
        civ,
        controlServer,
        audioBridge: audioBridge || null,
        port: ICOM_SERVER_PORT,
        host: ICOM_SERVER_HOST,
        username: process.env.ICOM_SERVER_USERNAME,
        password: process.env.ICOM_SERVER_PASSWORD,
        radioName: (process.env.ICOM_SERVER_RADIO_NAME || '').trim() || (lan ? 'IC-7300MK2' : RADIO_MODEL || 'IC-7300'),
        emulateAddr: ICOM_SERVER_EMULATE,
      });
      const ports = await icomLanServer.start();
      console.log(
        `Icom LAN server on ${ICOM_SERVER_HOST}: control ${ports.control}, CI-V ${ports.civ}, audio ${ports.audio}` +
          (audioBridge ? '.' : ' (no audio: AUDIO_RX_DEVICE is not set).') +
          (ICOM_SERVER_EMULATE != null ? ` Advertising CI-V 0x${ICOM_SERVER_EMULATE.toString(16)} (emulated; real radio 0x${icomLanServer.radioAddr.toString(16)}).` : '') +
          ' While a client has the radio, PiRO is paused.'
      );
    } catch (err) {
      console.error(`[icom-lan-server] Not started: ${err.message}. Check ICOM_SERVER_USERNAME and ICOM_SERVER_PASSWORD (1 to 16 printable characters) and that the ports are free.`);
      icomLanServer = null;
    }
  }
}

let shuttingDown = false;

/**
 * Unkeys the radio first thing on shutdown or a crash. Each bridge's stop()
 * puts back its own transmissions, but voice and paddle PTT from a browser
 * have no bridge, and controlServer.close() clears the PTT watchdog, so
 * without this a stop or crash mid-over would leave the radio
 * transmitting with nothing left to unkey it. Bypasses the CI-V queue
 * (see CivDriver#forcePttOff); never throws.
 */
async function emergencyUnkey(why) {
  if (!civ || typeof civ.forcePttOff !== 'function') return;
  if (CW_KEY_LINE && CIV_CONNECTION !== 'lan') {
    // The CW key line keys the radio without PTT: drop it too. LAN has no
    // serial lines, and the LAN paddle keys with CI-V PTT (issue #83).
    await civ.setKeyLine(CW_KEY_LINE, false).catch((err) => console.error(`[civ] Could not drop the CW key line (${why}): ${err.message}`));
  }
  try {
    const sent = await civ.forcePttOff({ timeoutMs: 1000 });
    if (!sent) console.error(`[civ] Could not send PTT off (${why}); check the radio is not transmitting.`);
  } catch (err) {
    console.error(`[civ] Sending PTT off failed (${why}): ${err.message}`);
  }
}

async function shutdown(signal, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\nShutting down (${signal})...`);
  // If a step below hangs, still exit (inside systemd's TimeoutStopSec=10).
  setTimeout(() => process.exit(exitCode), 8000).unref();
  try {
    await emergencyUnkey(signal);
    if (rigctlServer) await rigctlServer.stop(); // no more commands from other programs
    if (icomLanServer) await icomLanServer.stop(); // a LAN client gives back the radio
    if (scopeBridge) await scopeBridge.stop();
    if (cwDecoderBridge) await cwDecoderBridge.stop(); // CW3's worker must exit first (issue #81)
    if (rttyDecoderBridge) rttyDecoderBridge.stop();
    if (ft8Bridge) ft8Bridge.stop();
    if (ttyBridge) ttyBridge.stop();
    if (cwTxBridge) cwTxBridge.stop();
    if (cwPaddleBridge) cwPaddleBridge.stop();
    if (jttyDecoderBridge) jttyDecoderBridge.stop();
    if (oliviaDecoderBridge) oliviaDecoderBridge.stop();
    if (hellDecoderBridge) hellDecoderBridge.stop();
    if (sstvDecoderBridge) sstvDecoderBridge.stop();
    if (sstvTxBridge) sstvTxBridge.stop();
    if (wsprBridge) wsprBridge.stop();
    if (faxDecoderBridge) faxDecoderBridge.stop();
    if (easypalTxBridge) easypalTxBridge.stop();
    if (varaBridge) await varaBridge.stop();
    if (js8Bridge) await js8Bridge.stop();
    if (sttBridge) await sttBridge.stop();
    if (easypalDecoderBridge) easypalDecoderBridge.stop();
    if (bandConditions) bandConditions.stop();
    if (radeBridge) radeBridge.stop();
    if (freeDvReporterBridge) freeDvReporterBridge.stop();
    if (audioBridge) audioBridge.stop();
    if (controlServer) await controlServer.close();
    if (civ) await civ.close();
  } catch (err) {
    console.error('Error while shutting down:', err);
  } finally {
    process.exit(exitCode);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// A crash must not leave the transmitter keyed: unkey, then exit non-zero
// so systemd restarts the service. (Node's default for both is to exit
// at once, which skipped the unkey.)
async function onFatal(kind, err) {
  console.error(`Fatal ${kind}:`, err);
  if (shuttingDown) {
    process.exit(1);
    return;
  }
  shuttingDown = true;
  setTimeout(() => process.exit(1), 2000).unref();
  await emergencyUnkey(kind);
  process.exit(1);
}
process.on('uncaughtException', (err) => onFatal('uncaughtException', err));
process.on('unhandledRejection', (err) => onFatal('unhandledRejection', err));

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
