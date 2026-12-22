All settings are environment variables. For the systemd service they go in
`/etc/piro/piro.env`. A line that is missing means the default shown.

| Variable | Default | What it does |
|---|---|---|
| `CIV_CONNECTION` | `usb` | `lan` controls an IC-7300MK2 over its own network interface instead of USB. It needs the `ICOM_LAN_*` settings and the radio's CI-V time-out turned on. See [LAN setup and safety](Icom-LAN-Setup). |
| `CIV_SERIAL_PATH` | `/dev/ttyUSB0` | The radio's CI-V serial port. |
| `CIV_RADIO_MODEL` | none | Radio model, such as `IC-7300`. Picks the CI-V address. |
| `CIV_BAUD_RATE` | `19200` | Must equal the radio's "CI-V USB Baud Rate" menu setting. |
| `CIV_SCOPE_ENABLED` | off | `true` turns on the spectrum scope and waterfall. |
| `SCOPE_S9_LEVEL` | `100` | The raw scope value (1 to 255) of an S9 signal. The waterfall's rainbow colours end here. See [Waterfall colours](Components-in-Detail#waterfall-colours). |
| `SCOPE_TOP_LEVEL` | `160` | The raw scope value of an S9+60 dB signal, where the waterfall turns white. Must be above `SCOPE_S9_LEVEL`. |
| `CIV_MAXIMIZE_USB_LEVELS` | on | At start-up, sets the radio's USB audio levels to maximum. `0` or `false` leaves them alone. |
| `WS_PORT` | `8080` | Port for the web app and its WebSocket. |
| `LOGIN_PROXY` | off | `on` makes a login mandatory, through a login proxy on this Pi such as oauth2-proxy: PiRO listens on 127.0.0.1 only and refuses any request without a signed-in user. See [Access from the internet with a login](Internet-Access-and-Login). Off: no login. |
| `WS_HOST` | all | The address the web app listens on. Unset: every address the Pi has, or 127.0.0.1 with `LOGIN_PROXY` on. With the login on, nothing else is allowed. |
| `IDLE_LOGOUT_MINUTES` | `60` with the login on | With `LOGIN_PROXY` on: after this many minutes (1 to 1440) with no taps, clicks or keys, a browser warns for a minute, then closes its connection and goes to `IDLE_LOGOUT_URL`. `off` or `0`: no idle logout. Ignored with the login off. |
| `IDLE_LOGOUT_URL` | `/oauth2/sign_out?rd=%2Flogged-out.html` | Where an idle logout goes: oauth2-proxy's sign-out, then PiRO's "Logged out" page. Must start with `/` or `http(s)://`. |
| `AUDIO_RX_DEVICE` | none | ALSA capture device, such as `plughw:CODEC,0`. Audio and all decoders are off without it. |
| `AUDIO_TX_DEVICE` | same as RX | ALSA playback device for transmit audio. |
| `AUDIO_SAMPLE_RATE` | `48000` | Audio sample rate. |
| `AUDIO_CHANNELS` | `1` | Number of audio channels. |
| `TX_AUDIO_ECHO` | on | In SSB, AM, FM and FreeDV, a browser's microphone audio while transmitting is also played in every other browser, so people sharing the radio hear each other. `off` turns it off. |
| `AUDIO_OPUS_BITRATE` | `24000` | Opus bit rate for compressed audio, in bits per second (6000 to 128000). See [Compressed audio for remote use](Voice-Modes#compressed-audio-for-remote-use). `AUDIO_CODEC` is no longer used: each browser chooses. |
| `FT8_EARLY_DECODE_MS` | `2000` | Decode this many ms *before* the slot boundary (when the signal has ended) instead of at the boundary, so a guided reply is queued before the boundary and transmits in the very next slot rather than a parity cycle later. `0` decodes at the boundary (old behaviour). Lower it if late/slow-clock signals get clipped; raise it for more decode headroom. |
| `FT8_DECODE_TIMING` | off | `1` logs each decode's time, captured audio length, and early-vs-boundary to the journal, for tuning `FT8_EARLY_DECODE_MS`. |
| `FT8_TX_GRACE_MS` | `2000` | Start a transmission up to this many ms *after* the slot boundary (a small positive DT, which receivers tolerate) instead of waiting a full ~30 s parity cycle, whenever the reply is ready that late. Clamped per-send so the whole waveform still finishes before the next boundary. `0` only ever starts exactly on the boundary. |
| `SCREEN_TITLE` | `PiRO` | Title shown in the browser tab and on the page (a link to the source, see `SOURCE_CODE_URL`). |
| `JTTY_TX_FREQ_HZ` | `1450` | Audio frequency of JTTY's lowest tone, in Hz. The signal fills about 94 Hz above it. |
| `JTTY_RX_LOW_HZ`, `JTTY_RX_HIGH_HZ` | `200`, `2900` | Audio range, in Hz, searched for JTTY signals. The default is the whole range the decoder supports. Two extra fixed channels at 1350 and 1650 Hz (±150 Hz) are always searched as well. A narrower range saves a little CPU. |
| `JTTY_RX_QUALITY` | `economy` | JTTY decoder effort. `economy` uses about 40% of `full`'s CPU and decoded nearly as many weak signals in testing. `light` is in between, `full` matches WSJT-X's search exactly, and `auto` runs `full` but drops to `economy` when the Pi falls behind. |
| `OLIVIA_FREQ_HZ` | `1500` | Olivia's default audio centre frequency, in Hz, for sending and receiving, until it is changed in the UI. The signal is 250 Hz wide; the receiver searches 125 Hz either side. |
| `VARA_BW` | `500` | VARA bandwidth in Hz: `500`, `2300` or `2750`. See [VARA chat](VARA-Chat). |
| `VARA_NAME`, `VARA_QTH` | none | Your name and QTH, sent to the other station after the opening report, as VarAC's profile (`<NAME:…>`, `<QTH:…>`). `STATION_GRID` goes with them as the locator. |
| `STT_WHISPER_SERVER`, `STT_MODEL` | none | whisper.cpp's `whisper-server` program and the Whisper model it loads, for the STT checkbox. PiRO starts it while STT is ticked. See [whisper.cpp](Optional-Components#whispercpp-stt-checkbox). |
| `STT_THREADS` | `4` | Threads `whisper-server` uses (1 to 16). |
| `STT_PORT` | `8178` | The local port `whisper-server` is started on (127.0.0.1 only). |
| `STT_MAX_SEGMENT_SEC` | `10` | A long over is sent in pieces this long (5 to 28 s), so its text appears as it goes. Longer: a little more accurate, but later. |
| `STT_ENGINE` | see text | `whisper` or `deepgram`. Without it: Deepgram if `DEEPGRAM_API_KEY` is set and whisper.cpp is not, otherwise whisper.cpp. |
| `DEEPGRAM_API_KEY` | none | A Deepgram API key: speech to text in the cloud instead of whisper.cpp. See [Deepgram](Optional-Components#deepgram-stt-in-the-cloud). |
| `DEEPGRAM_MODEL` | `nova-3` | The Deepgram model. |
| `DEEPGRAM_KEYTERMS` | phonetics, numbers, Q-codes | Words Deepgram listens out for, separated by commas (up to 100). Replaces the built-in list. |
| `DEEPGRAM_LANGUAGE` | `en` | The language Deepgram expects. |
| `DEEPGRAM_URL` | `https://api.deepgram.com` | Only for testing against another Deepgram-compatible server. Must start with `https://`, since the API key goes with every request; anything else is refused with a warning and the default used. |
| `STT_URL` | none | A `whisper-server` already running (on another computer, say), e.g. `http://192.168.1.20:8178`. Used instead of the two above. |
| `VARA_AUDIO_LATENCY_MS` | `500` | How far VARA's transmit audio lags what is written to the sound card, in ms (0 to 2000). The modem holds PTT that much longer and times its replies to suit. JS8 uses it too, to start its frames 0.5 s into the slot. |
| `OLIVIA_SQUELCH` | on | `off` turns off PiRO's filtering of junk characters and decodes exactly as fldigi does with its squelch off. See [Olivia](Text-Modes). |
| `SSTV_SAVE_DIR` | none | If set, every received SSTV picture is also saved in this folder as a PNG (`YYYYMMDD-HHMMSSz-<mode>.png`, UTC). |
| `FAX_STATE_FILE` | `~/.config/piro/fax.json` | Where Radiofax keeps the sound card's measured clock error between restarts. |
| `FAX_RADIO_SETUP` | on | `off` stops Radiofax turning the radio's NR and auto notch off and selecting FIL1. |
| `FAX_CLEANUP` | on | `off` stops Radiofax mending crash-hit lines and speckle when a chart ends. |
| `EASYPAL_SAVE_DIR` | none | If set, every file received by EasyPal is also saved in this folder as it was sent (`YYYYMMDD-HHMMSSz-CALL-name.jpg`, UTC). |
| `EASYPAL_RADIO_SETUP` | on | `off` stops EasyPal turning the radio's NR and auto notch off and selecting FIL1. |
| `EASYPAL_TX_MODE` | `B` | EasyPal transmit robustness mode: `A`, `B` or `E`. B suits most HF paths; E is the most robust and slowest; A is fastest. |
| `EASYPAL_TX_BANDWIDTH` | `2.5` | EasyPal transmit bandwidth in kHz: `2.5` or `2.3`. |
| `EASYPAL_TX_QAM` | `16` | EasyPal transmit QAM: `4`, `16` or `64`. 4 is the most robust, 64 the fastest. |
| `EASYPAL_TX_PROTECTION` | `high` | EasyPal transmit error protection: `high` or `normal` (faster, needs a better signal). |
| `EASYPAL_TX_INTERLEAVE` | `short` | EasyPal transmit interleave: `short` or `long` (copes better with fading). |
| `EASYPAL_TX_RS` | `rs2` | Reed-Solomon protection for EasyPal pictures sent: `off`, `rs1` (least) to `rs4` (most). It lets the other station rebuild lost segments, but makes the file bigger. |
| `EASYPAL_TX_SECONDS` | `90` | The longest an EasyPal picture may take to send, 10 to 540 seconds. The picture is made smaller, and its JPEG quality lowered, until it fits. |
| `EASYPAL_TX_POWER_W` | none | TX power in watts while sending EasyPal (put back afterwards). Unset leaves the power alone. |
| `FAX_SAVE_DIR` | none | If set, every received radiofax chart is also saved in this folder as a greyscale PNG (`YYYYMMDD-HHMMSSz-fax.png`, UTC, the chart's start). |
| `SSTV_TX_MODE` | `S1` | SSTV transmit mode: `S1` (Scottie 1), or any mode id the receiver knows (`M1`, `M2`, `S2`, `SDX`, `R36`, `R72`, `PD90`, `PD120`, `PD180`, ...; see `src/audio/sstv-modes.js`). Read at startup. |
| `SSTV_TX_POWER_W` | none | TX power in watts while sending SSTV (put back afterwards). Unset leaves the power alone. |
| `SSTV_FSK_ID`, `SSTV_CW_ID` | on | `off` leaves out the FSK ID or the CW ID sent after each SSTV picture. Both use `STATION_CALLSIGN`. |
| `HELL_TONE_HZ` | `1000` | Feld-Hell's default audio tone, in Hz, for sending and receiving, until it is changed in the UI. The band frequencies the client tunes to assume the signal is at this tone. |
| `STATION_CALLSIGN`, `STATION_GRID` | none | Your callsign and Maidenhead grid. They set the FT8 default message and guided QSO, the FreeDV Reporter report, and WSPR's callsign (WSPR transmits only a plain call of up to 6 characters). |
| `FT8_AUTO_CQ_REPEATS` | `5` | FT8/FT4 **Auto** mode: when you call CQ with Auto on and nobody answers, how many times the server re-sends your CQ automatically (parity-correct, every second slot). Your first CQ isn't counted; after this many unanswered auto-CQs it stops and leaves Auto armed for your next call. `0` = watch only, no auto-repeat. |
| `WSPR_GRID` | `STATION_GRID` | The Maidenhead grid WSPR sends (the first 4 characters) and reports to wsprnet.org (4 or 6 characters, such as `QF22` or `QF22LB`). |
| `WSPR_UPLOAD` | on | `off` stops WSPR spots going to wsprnet.org. Uploading also needs `STATION_CALLSIGN` and a grid. |
| `WSPR_UNATTENDED` | off | `on` makes WSPR receive by itself 10 minutes after the last browser leaves: the radio goes to the WSPR frequency of its band (USB, DATA on), and goes back to how it was when a browser connects. It never transmits then. See [WSPR](WSPR). |
| `WSPR_BAND_CYCLE` | on | While WSPR receives unattended, it moves to the next band every `WSPR_BAND_MINUTES`, 160 m up to 6 m and round again, and starts the antenna tuner after each change. `off` stays on the one band. |
| `WSPR_BAND_MINUTES` | `6` | Minutes on each band in the unattended band cycle. WSPR slots are 2 minutes, so it is rounded to an even number; 2 changes band every slot. |
| `WSPR_SKIP_BANDS` | none | Bands left out of the unattended band cycle, separated by commas: for example `160m,6m` (or `160,6`). The bands are 160m 80m 40m 30m 20m 17m 15m 12m 10m 6m. If the radio is on a skipped band, the cycle starts on the next one. |
| `TLS_CERT_PATH`, `TLS_KEY_PATH` | none | Set both to serve HTTPS and WSS. Needed for the microphone from other devices. |
| `ALLOWED_ORIGINS` | none | Extra web origins allowed to open the WebSocket, separated by commas, such as `https://radio.example.net`. Normally not needed: PiRO's own page is always allowed. Set it only behind a reverse proxy that changes the `Host` header. `*` allows any origin (not recommended). |
| `CIV_SILENT_RESTART_MINUTES` | off | If the radio hasn't answered CI-V for this many minutes (1 to 1440), PiRO exits so systemd restarts it and reopens the serial port. Helps only if the USB serial link wedged; a radio whose CI-V hung needs switching off and on. With the radio switched off, PiRO would restart every N minutes. |
| `RIGCTL_PORT` | none | Turns on the port for other programs, on this TCP port (Hamlib's usual one is `4532`). See [Other programs: the rigctl port](Other-Programs). |
| `RIGCTL_HOST` | `127.0.0.1` | Who can connect to it: `127.0.0.1` is programs on the Pi only; `0.0.0.0` is other computers too. |
| `RIGCTL_PTT` | off | `true` lets those programs key the radio. Without it they can't; unkeying always works. |
| `ICOM_SERVER_PORT` | none | Turns on the Icom LAN server: its control port (Icom's usual one is `50001`); CI-V and audio use the next two. See [Other programs: the Icom LAN server](Other-Programs#other-programs-the-icom-lan-server). |
| `ICOM_SERVER_USERNAME`, `ICOM_SERVER_PASSWORD` | none | The login programs must give. Both are needed: 1 to 16 printable characters each. |
| `ICOM_SERVER_HOST` | `0.0.0.0` | The address it listens on: all of the Pi's addresses, or one of them. |
| `ICOM_SERVER_RADIO_NAME` | the radio model | The radio's name as programs show it. |
| `ICOM_SERVER_EMULATE` | none | Makes the server advertise a different radio model, so a program that picks the radio by its CI-V address — SDR-Control, for example, and other software written for the IC-7300MK2 — treats PiRO as a networked radio and uses its LAN audio. A model name (`IC-7300MK2`) or a CI-V address (`0xB6`). Unlike `ICOM_SERVER_RADIO_NAME`, which changes only the displayed name, this changes the address the radio answers to. See [Emulating a networked radio](Other-Programs#emulating-a-networked-radio). |
| `CW_KEY_LINE` | none | USB only; ignored with `CIV_CONNECTION=lan`. `dtr` or `rts`: the CW paddle keys the radio with that line of the USB serial port. Set the radio's USB Keying (CW) to the same line. Unset or `off`: the paddle keys with CI-V PTT. See [CW](CW). |
| `CW_PADDLE_DELAY_MS` | `250` | How long the server holds paddle elements before sending them, so they go out with even timing (50 to 1000). Lower at home, higher on a poor link. |
| `SOURCE_CODE_URL` | PiRO's repository | Where the page's title links: the source of the PiRO you run. Leave it unset for an unchanged copy; if you have changed PiRO, point it at your own source (see [Licence](Credits-and-Licence#licence)). |
| `STATIC_DIR` | `src/client` | Folder the web app is served from. |
| `RNNOISE_BIN` | `rnnoise_demo` | Path to the patched `rnnoise_demo`. |
| `RNNOISE_WET` | `0.25,0.5,0.75,1.0` | Blend ratio for each level of the "RNN" button. |
| `HAMNOISE_QUALITY` | `classic` | `classic` or `v2`. See [HamNoise](Optional-Components#hamnoise-hamnoise-button). |
| `RADE_TX_BIN`, `RADE_RX_BIN`, `LPCNET_DEMO_BIN` | `radae_tx`, `radae_rx`, `lpcnet_demo` | Locations of the FreeDV RADE programs. |
| `RADE_VERSION` | `v1` | `v1` (stable) or `v2` (under development; both ends must match). |
| `RADE_TX_GAIN` | `4` | Transmit drive multiplier for RADE. |
| `DIGITAL_TX_GAIN_MIN_DB` | `-50` | Floor (most-negative dB) of the **TX Adjust** control for generated digital modes (FT8/FT4/WSPR/JS8/RTTY/SSTV/FreeDV/…). Attenuation-only; clamped to `[-120, -1]`. |
| `FREEDV_REPORTER_ENABLED` | on | `0` or `false` stops any reporting to the FreeDV Reporter. Reporting also needs the "FDV Spot" box ticked in the UI. |
| `FREEDV_REPORTER_HOST` | public service | Only for testing against your own Reporter server. |

`CIV_SCOPE_ENABLED` also accepts `1`. The reasoning behind the less obvious
defaults (`HAMNOISE_QUALITY`, `RADE_TX_GAIN`, `RADE_VERSION`,
`CIV_MAXIMIZE_USB_LEVELS`) is in `docs/ui-notes.md` and
`docs/civ-notes.md`.
