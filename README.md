# PiRO

PiRO is a web app for remote control of an Icom transceiver. It runs as one
Node.js service on a Raspberry Pi (or any small Linux machine) that is
connected to the radio by USB, or to an IC-7300MK2 over its native LAN
interface. USB is the default; see [LAN setup and safety](docs/icom-lan.md).
You open it in a browser on your network and
get frequency, mode and PTT control, RX/TX audio, a spectrum scope and
waterfall, and a set of digital-mode and noise-reduction tools. It needs no
Hamlib, no separate audio server and no extra apps.

![PiRO screenshot](https://raw.githubusercontent.com/StevPem/piro/refs/heads/main/gallery/piro.png)

Written by VK3TR. Licensed AGPL-3.0-only (see
[Licence](#licence)).

**Current build: v167.** This is the version the app shows next to its title.
It is the `CACHE_NAME` number in `src/client/sw.js`, which goes up with every
change to the web app.

This README has two parts:

- **[Part 1: For radio operators](#part-1-for-radio-operators)**: what
  PiRO is and does, how to install it, and how to use each mode.
- **[Part 2: For developers](#part-2-for-developers)**: how PiRO is built,
  its parts, the WebSocket protocol, and the tests.

[Credits](#credits) and the [Licence](#licence) are at the end.

## Warning!
Out of the box PiRO has NO login or password - so don't present it to the big bad internet or some rando will start controlling your rig! Always put it behind a firewall or VPN, or turn on the login (`LOGIN_PROXY`, below).

PiRO does accept the WebSocket only from its own page, so another web site
open in a browser on your network can't reach the radio through it. If
you put PiRO behind a reverse proxy that changes the host name, see
`ALLOWED_ORIGINS` in the [Configuration reference](#configuration-reference).
To let people in from the internet, put a login in front of it: see
[Access from the internet with a login](#access-from-the-internet-with-a-login).

---

## Part 1: For radio operators

1. [What PiRO does](#what-piro-does)
2. [What you need](#what-you-need)
3. [Installing PiRO](#installing-piro)
4. [Running PiRO as a systemd service](#running-piro-as-a-systemd-service)
5. [Optional components](#optional-components) (RNNoise, HamNoise, DeepCW, FreeDV RADE,
   whisper.cpp, Deepgram)
6. [Using PiRO](#using-piro): the screen, sharing the radio, voice, CW,
   the text modes, FT8 and FT4, WSPR, FreeDV, the picture modes
7. [Configuration reference](#configuration-reference)
8. [Updating](#updating)
9. [Troubleshooting](#troubleshooting)
10. [Hardware diagnostics](#hardware-diagnostics)

### What PiRO does

- **Rig control** over CI-V: frequency, mode, band, filter, PTT, TX power,
  S-meter, SWR and more.
- **Audio** both ways in the browser, using the radio's built-in USB sound
  codec through ALSA. Compressed audio (Opus, about 24 kbit/s each way)
  for use away from home over a VPN or mobile data. See
  [Compressed audio for remote use](#compressed-audio-for-remote-use).
- **Spectrum scope and waterfall** from the radio's CI-V scope data (opt-in).
- **A CW decoder** (DeepCW, a neural decoder) and an RTTY decoder.
- **RTTY, JTTY, Olivia and Feld-Hell**: one "TTY" button selects RTTY, then
  cycles through [JTTY](https://wsjt.sourceforge.io/) (WSJT-X's new text
  mode), [Olivia 8/250](https://en.wikipedia.org/wiki/Olivia_MFSK) (the
  robust MFSK keyboard mode) and
  [Feld-Hell](https://en.wikipedia.org/wiki/Hellschreiber) (text sent as a
  picture), all ported to JavaScript here and the last two compatible with
  fldigi. In all four, a text box and a Send button replace PTT; received
  text is decoded as it arrives, or for Feld-Hell painted in the scope and
  read from the picture as text. See
  [RTTY, JTTY, Olivia and Feld-Hell](#rtty-jtty-olivia-and-feld-hell).
- **JS8**: the TTY button's fourth choice is
  [JS8Call](https://github.com/JS8Call-improved/JS8Call-improved)'s
  keyboard mode at Normal speed, ported to JavaScript: every signal in the
  passband is decoded each 15-second slot, and what you type goes out a
  frame a slot. See [JS8](#js8).
- **Speech to text** (copy aid): the **STT** checkbox below Filter shows
  received speech as text under the S-meter, using
  [whisper.cpp](https://github.com/ggml-org/whisper.cpp) on the Pi (or
  another computer) or [Deepgram](https://deepgram.com) in the cloud, with
  the callsigns spelled in it picked out. An aid to copying, not a log. See
  [Speech to text](#speech-to-text-copy-aid).
- **VARA chat**: the TTY button's fifth choice is a VARA HF modem for
  keyboard QSOs with VARA Chat and VarAC users. It runs
  [Xara](https://github.com/x0rro/xara), an open-source VARA-compatible
  modem, on the Pi. See [VARA chat](#vara-chat).
- **EasyPal**: the Image button's second choice receives digital SSTV
  pictures sent by EasyPal or QSSTV (HamDRM), with Reed-Solomon recovery
  of lost segments, and sends a photo from the phone's camera or a chosen
  picture. See [EasyPal](#easypal).
- **Radiofax**: the Image button's third choice receives HF weather
  charts, such as the Bureau of Meteorology's VMC (Charleville) and VMW
  (Wiluna) broadcasts, drawn in place of the spectrum as they arrive. See
  [Radiofax](#radiofax).
- **SSTV** (the Image button): receive pictures in 25 modes (Martin, Scottie, Robot, PD,
  Wraase, Pasokon), recognised automatically from their VIS header, drawn as
  they arrive and then slant-corrected, with a strip of recent pictures to
  view full size or save; and send a photo from the phone's camera or an
  image file, cropped and tagged with your callsign, followed by an FSK ID
  and a CW ID. See [SSTV](#sstv).
- **FT8**: band-activity decoding, manual TX, and a guided QSO sequence that
  suggests each reply (you still send every message yourself), and a chime
  when someone calls you. Optional PSK Reporter spotting.
- **WSPR** (the third choice of the DIGI button, after FT8 and FT4): receive
  and transmit, with the decoder ported to JavaScript from WSJT-X's wsprd.
  Spots go to [wsprnet.org](https://www.wsprnet.org). It can also receive
  on its own when nobody is connected. See [WSPR](#wspr).
- **Current conditions**: a link beside "Band" opens a table that rates
  each band Great to Dismal for your station (from WSPR spots PiRO decoded)
  and for your local area (from wsprnet.org spots of WSPR reporters around
  your grid). See [Current conditions](#current-conditions).
- **FreeDV RADE** digital voice, with optional reporting to the
  [FreeDV Reporter](https://qso.freedv.org) map.
- **A noise reducer for received audio**: "HamNoise" (a neural denoiser
  trained on HF signals). RNNoise is also supported but hidden for now.
- **A port for other programs** (opt-in): loggers and other programs that
  can use Hamlib's "NET rigctl" can read and set the frequency and mode,
  and (if you allow it) key the radio, through PiRO. Control only, no
  audio. See [Other programs: the rigctl port](#other-programs-the-rigctl-port).
- **An Icom LAN server** (opt-in): programs written for Icom's network
  protocol, such as wfview and Icom's RS-BA1, can connect to PiRO as if to a
  networked Icom radio, with CI-V, audio and the scope. While one has the
  radio, PiRO pauses. See [Other programs: the Icom LAN server](#other-programs-the-icom-lan-server).
- **A voice squelch** for SSB, AM and FM: mutes the hiss between overs by
  listening for the pitch of a voice, so it needs no level setting and
  ignores carriers and static crashes. See [Voice squelch](#voice-squelch).

PiRO is made for Icom radios with a USB CI-V port and USB audio codec. The
CI-V address table covers the IC-7300, IC-7610, IC-9700, IC-705, IC-7100,
IC-7850 and IC-7851, and `IC-7300` is the default model. Spectrum-scope
behaviour varies by radio and firmware (see `docs/civ-notes.md`).

### What you need

| | |
|---|---|
| Computer | A Raspberry Pi 3, 4, 5 or Zero 2 W, or any Linux machine. Use a **64-bit** OS: the CW 3 decoder needs `onnxruntime-node`, which has no 32-bit ARM build. |
| OS | Raspberry Pi OS or Debian 12 "Bookworm" or newer. Other distributions work if you adjust the package names. |
| Node.js | 18 or newer. 20 or 22 is recommended. |
| Radio | An Icom transceiver connected by USB. The one cable gives a CI-V serial port and, on most models, a USB audio codec. |
| System packages | `alsa-utils` (audio), `git`. `build-essential` and `python3` are only needed if `npm install` has to compile the serial-port module itself. |
| Accurate clock | FT8 works in UTC 15-second slots, so the clock must be right. Raspberry Pi OS runs `systemd-timesyncd` by default. A Pi has no battery clock, so it needs the network at boot. |

### Installing PiRO

These steps take a fresh Raspberry Pi OS or Debian install as far as the app
running in a browser. `docs/install-debian.md` has the same steps with more
explanation.

**1. Update the system and install the packages.**

```bash
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y git alsa-utils build-essential python3
```

**2. Install Node.js 20 or newer.** Debian's own package is often too old.
NodeSource gives a current version on both ARM and x86:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node --version      # must print v20 or higher
```

**3. Get PiRO and install its Node dependencies.**

```bash
git clone https://github.com/StevPem/piro.git ~/PiRO
cd ~/PiRO
npm install
npm test            # optional: runs the unit tests, no radio needed
```

**4. Let your user open the serial port and audio device.** Log out and back
in afterwards. (The systemd service in the next section does not need this,
because it adds the groups itself. You need it to run PiRO by hand.)

```bash
sudo usermod -a -G dialout,audio $USER
```

<a id="radio-settings"></a>
**5. Set up the radio.** PiRO can't change these over CI-V, so set them on
the radio. The menu names are the IC-7300's; other Icom radios have
similar ones.

CI-V (Menu > Set > Connectors > CI-V):

- **CI-V USB Port**: **Unlink from [REMOTE]**, so the USB port uses its
  own baud rate below.
- **CI-V USB Baud Rate**: PiRO's `CIV_BAUD_RATE` must match it. The
  default is 19200. Scope use usually needs 115200.
- **CI-V Transceive**: ON.
- **CI-V Address**: note it (0x94 is the IC-7300 factory default).

Audio (Menu > Set > Connectors):

- **MOD Input > DATA OFF MOD**: **MIC,USB**. This lets the browser's
  microphone transmit in SSB, AM and FM. Without it the radio keys up but
  sends its own microphone, not yours. With MIC,USB the radio's
  front-panel microphone is live too, so anything it hears in the shack
  goes on the air with the remote operator. Choose **USB** instead if
  nobody uses the radio's own microphone.
- **MOD Input > DATA MOD**: **USB**. Needed for FT8, RTTY, SSTV and every
  other data mode. Without it the radio keys up but sends nothing.
- **MOD Input > USB MOD Level** and **ACC/USB Output Select > AF Output
  Level**: PiRO sets both to maximum when it starts. Set
  `CIV_MAXIMIZE_USB_LEVELS=false` to keep your own.
- **ACC/USB Output Select**: **AF** (the default), so the received audio
  reaches PiRO.
- **USB SEND/Keying > USB SEND**: **OFF** (the default). Linux raises the
  serial port's DTR and RTS lines when PiRO opens it. If USB SEND used one
  of them, the radio could transmit as soon as PiRO starts.
- **USB SEND/Keying > USB Keying (CW)**: OFF, unless you use the CW
  paddle. See [CW](#cw).

**6. Connect the radio and find its devices.**

```bash
ls /dev/ttyUSB* /dev/ttyACM*     # CI-V serial port, usually /dev/ttyUSB0
arecord -l                       # the radio's USB audio codec, e.g. "card 1: CODEC"
```

The audio device name for PiRO is `plughw:<card name>,0`, for example
`plughw:CODEC,0`.

**7. Start it.**

```bash
CIV_SERIAL_PATH=/dev/ttyUSB0 \
CIV_RADIO_MODEL=IC-7300 \
CIV_BAUD_RATE=19200 \
AUDIO_RX_DEVICE=plughw:CODEC,0 \
npm start
```

**8. Open `http://<pi-hostname-or-ip>:8080`** in a browser on the same
network. You should see the frequency display filled in and the status light
showing "Connected". Press Ctrl+C to stop it, then continue to
[Running PiRO as a systemd service](#running-piro-as-a-systemd-service) to
make it start at boot.

Leave out `AUDIO_RX_DEVICE` if you only want CI-V control. Audio, and the
decoders that use it, are then switched off.

The radio's CI-V port usually shows up as `/dev/ttyUSB0` or
`/dev/ttyACM0`. Check `dmesg` after plugging it in. If you have other
USB serial devices, a udev rule gives the radio a name that never
changes.

**Microphone access from other devices.** Browsers only allow the microphone
on HTTPS pages (or `localhost`). To transmit from a phone or laptop, serve
PiRO over HTTPS with `TLS_CERT_PATH` and `TLS_KEY_PATH`. For a quick
self-signed certificate:

```bash
sudo mkdir -p /etc/piro
sudo openssl req -x509 -newkey rsa:2048 -keyout /etc/piro/key.pem -out /etc/piro/cert.pem \
  -days 825 -nodes -subj "/CN=$(hostname).local"
sudo chown $USER /etc/piro/key.pem /etc/piro/cert.pem && sudo chmod 600 /etc/piro/key.pem   # the service runs as you
```

Browsers show a warning for self-signed certificates the first time. See
`docs/pwa-notes.md` for alternatives (mkcert, a reverse proxy) and for
installing PiRO to a home screen.

### Running PiRO as a systemd service

A service starts PiRO at boot, restarts it if it stops, and keeps its log in
the journal. Two files in [`deploy/`](deploy/) do the work: `piro.service` (the
unit) and `piro.env.example` (all your settings).

**1. Put your settings in `/etc/piro/piro.env`.**

```bash
cd ~/PiRO
sudo install -D -m 644 deploy/piro.env.example /etc/piro/piro.env
sudo nano /etc/piro/piro.env      # set CIV_SERIAL_PATH, CIV_RADIO_MODEL, CIV_BAUD_RATE,
                                  # AUDIO_RX_DEVICE, STATION_CALLSIGN, ... and save
```

**2. Install the unit.** This fills in your username, the PiRO folder and the
path to Node:

```bash
sed -e "s|@USER@|$USER|" -e "s|@DIR@|$PWD|" -e "s|@NODE@|$(command -v node)|" \
  deploy/piro.service | sudo tee /etc/systemd/system/piro.service > /dev/null
```

The unit runs PiRO as your user, adds the `dialout` and `audio` groups for it,
and reads `/etc/piro/piro.env`.

If the radio is switched off or its USB cable is pulled, PiRO exits and
systemd starts it again every 5 seconds until the radio is back. Run by
hand (`npm start`), PiRO just exits; start it again when the radio is on.

**3. Enable and start it.**

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now piro
systemctl status piro               # should say "active (running)"
journalctl -u piro -f               # live log; Ctrl+C to leave
```

**Everyday commands.**

```bash
sudo systemctl restart piro         # after editing /etc/piro/piro.env
sudo systemctl stop piro            # frees the serial port (only one program can hold it)
sudo systemctl disable piro         # stop it starting at boot
```

**Notes.**

- Only one program can use the CI-V serial port at a time. Stop the service
  before running a manual diagnostic script or another CAT program.
- Under systemd the `PATH` is minimal but includes `/usr/local/bin`, which is
  where the instructions above put `rnnoise_demo` and the RADE tools. If you
  installed them elsewhere, set `RNNOISE_BIN` and the `RADE_*_BIN` variables
  to full paths in `/etc/piro/piro.env`.
- USB devices can appear a moment after boot. If the radio is switched on
  later than the Pi, `Restart=on-failure` brings PiRO back up when it exits.
  For a device name that never changes, write a udev rule for the radio's
  serial number and point `CIV_SERIAL_PATH` at it.
- If you already run an older install under another unit name (for example
  `icom-rig-pwa`), keep using that name in the commands above, or disable it
  and install this one. Do not run two services on the same port.

**Hardening.** The unit limits what PiRO, and the programs it starts, can
do. They can't gain privileges, and they get a private `/tmp`. They can't
write to `/usr`, `/boot` or `/etc`, or change kernel settings. Network use
is limited to what PiRO needs. The serial port, the sound card and your
home folder are untouched. `systemd-analyze security piro` rates it about
4 ("OK"), where the unit without these lines rated 9 ("UNSAFE"). These
lines have not yet been tried on a Pi. If something stops working (a save
folder can't be written, a helper program won't start), turn the setting
off with an override, then tell us which:

```bash
sudo systemctl edit piro            # add, for example:
                                    #   [Service]
                                    #   ProtectSystem=no
sudo systemctl restart piro
```

An install made before v133 has the old unit. To get these lines, re-run
step 2 above (it rewrites `/etc/systemd/system/piro.service`; your settings
in `/etc/piro/piro.env` are kept), then `sudo systemctl daemon-reload` and
`sudo systemctl restart piro`.

### Optional components

PiRO works with just the steps above. Each feature in this section needs
something extra, and each one switches itself off cleanly (the button does
nothing and an error is shown) if its part is missing.

| Feature | What it needs | Where |
|---|---|---|
| CW decoders, RTTY, FT8, scope, "HamNoise" button | Nothing extra: they are bundled and installed by `npm install` | |
| "CW 3" decoder (DeepCW) | The bundled model and `onnxruntime-node` (installed by `npm install`) | [DeepCW](#deepcw-cw-3-decoder) |
| "RNN" button (hidden for now) | A patched `rnnoise_demo` that you build | [RNNoise](#rnnoise-rnn-button) |
| FreeDV RADE mode | `rade_c` built and installed | [FreeDV RADE](#freedv-rade) |
| "STT" checkbox (speech to text) | whisper.cpp's `whisper-server` built, and a Whisper model (or one running on another computer) | [whisper.cpp](#whispercpp-stt-checkbox) |
| "STT" checkbox, in the cloud instead | A Deepgram account and API key, and an internet connection | [Deepgram](#deepgram-stt-in-the-cloud) |

#### RNNoise ("RNN" button)

**Hidden for now.** The RNN button is not shown in the app (since v84);
the server's RNNoise support is unchanged. To show it again, set
`RNNOISE_IN_UI` to `true` near the top of the RNN section in
`src/client/app.js`. The rest of this section describes it when shown.

[RNNoise](https://github.com/xiph/rnnoise) is a small neural network that
removes noise from speech. PiRO runs RNNoise's example program,
`rnnoise_demo`, as a background process and sends the received audio through
it. It is not installed by `npm install`, and **PiRO needs a modified copy of
`rnnoise_demo`**.

**Why it is modified.** Stock `rnnoise_demo` always writes fully denoised
audio. On weak HF signals that tends to mute the signal along with the noise.
The patched copy in [`third_party/rnnoise/rnnoise_demo.c`](third_party/rnnoise/rnnoise_demo.c)
takes an optional third argument, `wet`, and writes
`wet × denoised + (1 − wet) × original`. PiRO's "RNN" button steps through
several `wet` levels (by default 25%, 50%, 75% and 100%), so you can choose how
hard to filter. With `wet` left out the patched program behaves exactly like
stock RNNoise. PiRO always passes `wet`, so an unpatched build will not work.

**Build and install it** (a Pi 4 takes a few minutes):

```bash
sudo apt install -y build-essential autoconf automake libtool pkg-config curl
git clone https://github.com/xiph/rnnoise.git ~/rnnoise
cd ~/rnnoise
cp ~/PiRO/third_party/rnnoise/rnnoise_demo.c examples/rnnoise_demo.c   # the patch
./autogen.sh          # this also downloads RNNoise's trained model
./configure
make
sudo install -m 755 examples/rnnoise_demo /usr/local/bin/rnnoise_demo
```

`autogen.sh` downloads the model file from the RNNoise project, so the Pi
needs internet access for that step. The patched file was written against
RNNoise's current example, which calls `rnnoise_create(NULL)` to use the built-in
model. If a future RNNoise release changes `examples/rnnoise_demo.c`
substantially, re-apply the small change by hand: add the optional `wet`
argument and the blend line shown in the patched file.

**Check it.** This should create `/tmp/out.raw`, the same size as the input
minus one frame, with no error:

```bash
head -c 960000 /dev/zero > /tmp/in.raw     # 10 s of silence, 48 kHz 16-bit mono
rnnoise_demo /tmp/in.raw /tmp/out.raw 0.5 && ls -l /tmp/out.raw
```

**Tell PiRO where it is.** If it is on the `PATH` (`/usr/local/bin` is, even
under systemd) you need nothing. Otherwise set `RNNOISE_BIN=/full/path`. To
change the blend levels set `RNNOISE_WET`, a comma-separated list such as
`RNNOISE_WET=0.3,0.6,1.0`. The number of values sets the number of button
levels.

RNNoise only changes the audio you hear in the browser. The CW, RTTY, FT8
and FreeDV decoders always read the raw audio. It requires
`AUDIO_RX_DEVICE`.

#### HamNoise ("HamNoise" button)

[HamNoise](https://github.com/e04/HamNoise) is a neural denoiser trained on HF
signals, with separate CW and voice models. Its WebAssembly models are
bundled in `models/hamnoise/`, so there is nothing to install. PiRO picks the
CW or voice model to match the radio's mode. It is switched on with the
"HamNoise" button after "NR" (or under "RNN" when that is shown; the two are
mutually exclusive).

HamNoise has two model generations. PiRO defaults to `classic`, which is light
enough for a Raspberry Pi. HamNoise's own newer `v2` models use roughly 36 to
53% of real time on a fast PC, and a Pi cannot keep up with them: the server
pins at 100% CPU. Set `HAMNOISE_QUALITY=v2` only on hardware that you have
tested.

In the author's testing, HamNoise helps on moderate signals (around S4 and up) where
RNNoise, which was trained on general speech noise rather than HF noise, is
more likely to mute them.

#### DeepCW ("CW 3" decoder)

The model is bundled in `models/deepcw/` and runs in Node through
`onnxruntime-node`, which `npm install` fetches. It needs a 64-bit OS on a Pi.
If `onnxruntime-node` cannot load, the "CW 3" decoder is unavailable, and
since v84 that is the only CW decoder the app shows. The other two still
work: show them again with `CW_DECODERS_IN_UI` (see the CW section).

#### FreeDV RADE

FreeDV mode needs the compiled tools from
[rade_c](https://github.com/freedv/rade_c): `radae_tx`, `radae_rx` and
`lpcnet_demo`, plus `librade.so`. Follow rade_c's own README to build it (it
uses CMake), then install the three programs and the shared library where
PiRO can find them:

```bash
cd ~/rade_c      # wherever you built it
find . \( -name radae_tx -o -name radae_rx -o -name lpcnet_demo -o -name 'librade.so*' \) -type f   # locate the build outputs
sudo install -m 755 <path>/radae_tx <path>/radae_rx <path>/lpcnet_demo /usr/local/bin/
sudo cp -a <path>/librade.so* /usr/local/lib/ && sudo ldconfig
```

PiRO finds the tools through the `PATH`, or through `RADE_TX_BIN`,
`RADE_RX_BIN` and `LPCNET_DEMO_BIN`. It also uses `stdbuf` from GNU coreutils,
which is already present on Debian and Raspberry Pi OS. `docs/ui-notes.md`
("The RADE codec bridge") describes the pipeline, and `RADE_TX_GAIN` (default
`4`) sets the TX drive. Adjust it by ear and by your radio's power meter or ALC
if the transmit level seems low or distorted. RADE is installed separately,
and nothing else in PiRO needs it.

#### whisper.cpp ("STT" checkbox)

Speech to text uses [whisper.cpp](https://github.com/ggml-org/whisper.cpp)
(MIT), OpenAI's Whisper in plain C++. PiRO talks to its HTTP server,
`whisper-server`. Build it and fetch a model:

```bash
sudo apt install -y git cmake build-essential
sudo git clone https://github.com/ggml-org/whisper.cpp /opt/whisper.cpp
sudo chown -R "$USER" /opt/whisper.cpp
cd /opt/whisper.cpp
cmake -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j4 --target whisper-server
sh ./models/download-ggml-model.sh base.en-q5_1     # about 60 MB
```

Then add these to `/etc/piro/piro.env` and restart PiRO (`sudo systemctl restart piro`):

```
STT_WHISPER_SERVER=/opt/whisper.cpp/build/bin/whisper-server
STT_MODEL=/opt/whisper.cpp/models/ggml-base.en-q5_1.bin
STT_THREADS=4
```

PiRO starts `whisper-server` when STT is ticked and stops it when it is
unticked (or the last browser leaves), so the model only uses memory (a
few hundred MB for `base.en`) while STT is on. Loading takes a few seconds.

**Which model.** `base.en-q5_1` is a good start on a Pi 5. On a Pi 4 use
`tiny.en-q5_1` (faster, less accurate), or run the server on a faster
computer instead. The `.en` models are English only, and better at it.
`small.en-q5_1` is more accurate again, but too slow for a Pi.

**On another computer.** Build whisper.cpp there the same way, start it
with `whisper-server -m models/ggml-base.en-q5_1.bin --host 0.0.0.0 --port
8178 -l en`, and set `STT_URL=http://that-computer:8178` instead of the two
settings above. The audio of each over is sent to it over your network.

#### Deepgram (STT, in the cloud)

Instead of whisper.cpp, speech to text can use
[Deepgram](https://deepgram.com), a paid speech-to-text service. Nothing
runs on the Pi, so it never falls behind, and its Nova-3 model copies
better than the Whisper models a Pi can run. But:

- **The received audio leaves your station.** Each over is sent to
  Deepgram's servers (in the USA) over the internet.
- **It costs money.** Deepgram charges by the minute of audio sent, so
  only by the overs heard while STT is ticked, not the silence between.
  See Deepgram's pricing page.
- **It needs the internet.** Without it, STT shows an error; untick it, or
  set up whisper.cpp as well and switch back.

Create an account at [deepgram.com](https://deepgram.com), make an API key
in its console, and add it to `/etc/piro/piro.env`, then restart PiRO
(`sudo systemctl restart piro`):

```
DEEPGRAM_API_KEY=your-key
```

With only a key set, PiRO uses Deepgram. If whisper.cpp is set up too,
add `STT_ENGINE=deepgram` to choose Deepgram (or `STT_ENGINE=whisper` to
go back). The status line ends with "Deepgram (cloud)" while it is used.

Optional settings:

- `DEEPGRAM_MODEL`: `nova-3` by default.
- `DEEPGRAM_KEYTERMS`: words and phrases Deepgram listens out for,
  separated by commas. By default: the phonetic alphabet, the numbers
  (with "niner"), "five nine", and CQ, QSL, QRZ, QTH, QSY, "seventy
  three", over, roger and copy. Your own list replaces it. Up to 100;
  spaces in a phrase can be written as spaces or `%20`. Nova-3 calls these
  keyterms; older models get them as keywords.
- `DEEPGRAM_LANGUAGE`: `en` by default. See Deepgram's documentation for
  the languages each model takes.

Keep the key private: anyone with it can spend your credit. PiRO only
sends it to Deepgram, never to browsers or the log.

### Using PiRO

Open `http://<pi-hostname-or-ip>:8080` (or `https://` if you set up a
certificate) in a browser. A phone works well. You can add PiRO to the
home screen: see `docs/pwa-notes.md`.

#### The screen

From the top:

- **Connected (2)**, at the top right: whether this browser is connected
  to PiRO, and how many browsers are connected now, yours included.
- **Frequency.** Tap it to type a new one, in MHz, or **drag the box left
  and right to tune** — a slow drag steps in 100 Hz, a fast swipe in 1 kHz.
  On a desktop you can **scroll the wheel** over it: over a single digit it
  steps that digit's place, elsewhere 100 Hz a notch (1 kHz with Shift). A
  row of ticks slides under the green centre mark as it changes. The
  **−10**, **−1**, **+1** and **+10** kHz buttons step it too, and
  **hold one down** to repeat. It is shown in groups, like 14.195.000.
- **Band**: 160 m to 6 m. In the digital and picture modes a band button
  goes to that mode's usual frequency on the band (see each mode below).
  **Current conditions**, beside "Band", opens the band conditions table
  (see [Current conditions](#current-conditions)).
- **Mode**: two rows of four.
  - **SSB**, **AM**, **FM** and **CW** are the radio's own modes. SSB picks
    the usual sideband (LSB below 10 MHz, USB above). Press it again to
    swap sidebands. It reads **LSB** or **USB** while selected.
  - **TTY** steps through RTTY, JTTY, Olivia, JS8, VARA and Feld-Hell.
  - **DIGI** steps through FT8, FT4 and WSPR.
  - **FreeDV** is RADE digital voice.
  - **Image** steps through SSTV, EasyPal and Radiofax.

  Each button shows the mode it is in.
- **Receive buttons**: **P.Amp** (Off, 1, 2), **NR**, **Notch** and
  **Filter** (1, 2, 3). Each press steps to the next setting. Below them
  are **HamNoise** (see [HamNoise](#hamnoise-hamnoise-button)) and
  **Squelch** (see [Voice squelch](#voice-squelch)).
- **Meter.** Tap its title to choose what it shows: **S-meter**, **SWR**
  or **ALC**, then round again. The labels under the bar change to match.
  Each browser remembers its own choice.
  - **S-meter**: S0 to S9, then +10 to +60 dB (red over S9). While you
    transmit it shows SWR instead, as the S-meter reads nothing then.
  - **SWR**, while you transmit: 1.0 to 5.0, green up to 1.5, amber to 3,
    red above. On receive it says "on transmit".
  - **ALC**, while you transmit: the radio's ALC meter as a percent of its
    scale (CI-V reports 0 to 120). Use it with **Mic** to set your drive.
    On receive it says "on transmit". Not yet checked against the radio's
    own ALC meter.
- **The controls row**: **Speaker**, **Audio**, **Tuner**, **Tune**, **Mic**
  and **Power**, on one line. Each shows its name small above its setting.
- **Speaker** starts the received audio. Browsers only play sound after a
  tap, so it starts off. **Audio** picks full or compressed audio for this
  browser (see [Compressed audio for remote use](#compressed-audio-for-remote-use)).
- **Tuner** turns the antenna tuner on and off. **Tune** starts one tune.
- **Mic**: microphone gain for this browser, +20 dB to −20 dB (0 dB to
  start). Shown whenever the PTT button is. Microphones differ a lot
  between phones, laptops and headsets, so each browser has its own
  setting and remembers it. It changes only your voice from this
  browser's microphone (including FreeDV), not the digital modes, whose
  audio is made on the Pi. Above about 80% of full scale, peaks are
  rounded off rather than clipped hard. Watch the **ALC** meter while you
  talk to set it. Not tested on air.
- **TX Adjust**: software drive for the digital and data modes (FT8/FT4,
  WSPR, JS8, RTTY, SSTV, FreeDV and the rest) — the counterpart to
  **Mic** for the audio PiRO generates on the Pi, so it shows only in those
  modes. A compact dB value; tap it for a slider. Attenuation only, 0 dB
  down to a floor (`DIGITAL_TX_GAIN_MIN_DB`, −50 dB by default): like
  WSJT-X's Pwr slider, set it while watching the **ALC** meter. Unlike
  **Mic**, it is one shared setting for the radio, so every browser sees the
  same value.
- **Power**: 100, 75, 50, 25 or 5 W (1 to 5 W in WSPR).
- **Spectrum scope and waterfall**, if `CIV_SCOPE_ENABLED=true` and your
  radio sends scope data. It stays centred on your frequency. **Scope
  Span** sets its width, 2.5 to 500 kHz (100 kHz to start). Tap the trace
  or the waterfall to tune there: to the nearest kHz, or exactly in CW and
  RTTY. The **RX Gain** slider (0 to 255) is on the right. In the digital
  and picture modes the scope shows the 0 to 3 kHz audio from the radio
  instead, like WSJT-X's waterfall.
- **PUSH TO TALK**: hold the button, or hold the Space bar. The microphone
  needs HTTPS (see [Installing PiRO](#installing-piro)). In CW and in the
  text modes the PTT button is replaced (see below).
- **Notes**, under PTT, for messages to the other operators (see below).

The buttons show what the radio is really set to, including changes made
on its front panel. On HTTPS the page also keeps a phone's screen on, so
it doesn't lock while you listen.

**The 10-minute limit.** PiRO stops any transmission that has gone on for
10 minutes. The Australian class licence requires this for remotely
controlled stations. The server does it, so it works even if your browser
crashes or the network drops. Modes that transmit without PTT (CW text,
for example) have their own limits.

PiRO doesn't wait that long when it knows something is wrong. If the
browser holding PTT disconnects, or stops answering the server's pings
for about 15 to 30 seconds (a phone that lost its signal), PTT is released
at once. PiRO also sends PTT off to the radio when the service stops or
crashes. That emergency unkey cancels queued transmissions and blocks new
RF starts while shutdown puts settings back.

**No changes while transmitting.** While the radio is transmitting (voice,
the CW paddle, CW text, or a digital or picture mode), the frequency, band,
mode and the radio's other settings can't be changed: PiRO says "Can't
change that while transmitting." in every browser that tries. Stop or
release PTT first. A change part-way through a transmission could put the
microphone or more power on the air, or move the signal. Stop, PTT release
and the abort buttons always work.

**When the radio doesn't confirm it has stopped.** After a transmission
PiRO waits for the radio to confirm it has unkeyed, trying a few times.
Only then does it put back what it changed for the transmission (DATA
mode, power, the RTTY tuning). If the radio never confirms, every browser
shows "PTT release not confirmed: the radio may still be transmitting",
the radio is left as it was, and the 10-minute limit still applies. Check
the radio, then press Stop or release PTT to try again. Once the radio
confirms, PiRO puts the settings back, except one you changed by hand
meanwhile, which it leaves as you set it and says so.

#### Sharing the radio

Several people can have PiRO open at once, on any device. The number in
brackets after **Connected**, at the top right, is how many browsers have
it open now, yours included.

- Every browser shows the same radio settings and the same mode. Pick SSTV
  on one phone and the others switch to SSTV too. A browser opened later
  starts in the same mode. What you are typing, and an FT8 QSO you are
  working, stay in your own browser.
- Everyone has the same control. Nothing stops two people transmitting at
  once, and two microphones at once garble the audio. Agree who has the
  radio: the notes help.
- **You hear each other transmit.** In SSB, AM, FM and FreeDV, what one
  person says into their phone while transmitting is also played in every
  other browser, as if it were received audio (the radio itself is silent
  while transmitting). That makes a group net work. You don't hear
  yourself. It is off in the data modes (FT8, RTTY, SSTV and the rest) and
  with DATA mode on. To turn it off, set `TX_AUDIO_ECHO=off`.
- When the last browser closes, PiRO stops any transmission and the
  receivers. Phones disconnect often, so don't rely on a page staying open.

**Notes.** Under the PTT button is a box for short notes to the other
people using the radio, for example "VK3ABC: on 40 m FT8 until 16:30" or
"can I have it after the net?". Type one and press Enter or Send; it
appears in every browser with the time, and the three most recent are
shown, newest first. In the other browsers a new note plays a short chime
and flashes the screen once (on a device set to reduce motion, only the
notes light up). Opening or reconnecting PiRO makes no sound. Nobody signs
in, so put your callsign in the note. The notes are kept on the Pi (a
browser opened later sees them) and cleared after an hour with no new
note, or two minutes after the last browser closes. Browsers only play
sound once the page has been tapped, and a phone that is locked or has the
browser in the background usually won't chime at all.

#### Access from the internet with a login

PiRO has no login unless you turn one on. To open it to a group, such as
club members, put a login proxy in front of it and set `LOGIN_PROXY=on`.
[oauth2-proxy](https://oauth2-proxy.github.io/oauth2-proxy/) works: it
signs people in through the club's web site (for example a WordPress site
with an OAuth or OpenID Connect server plugin) and only then passes them
to PiRO, WebSocket included. A web server such as Caddy in front of it
provides HTTPS, which the microphone needs.

With `LOGIN_PROXY` on, the login is mandatory:

- PiRO listens on this Pi only (127.0.0.1), so only a proxy on the same
  Pi can reach it.
- Every page, file and WebSocket needs the signed-in user that the proxy
  passes on (`X-Forwarded-User` or `X-Forwarded-Email`). Without one PiRO
  answers 401 "Login required". The log shows who connects.
- The only page without a login is the "Logged out" page.
- PiRO won't start with a setting that leaves a way round the login:
  `WS_HOST` other than 127.0.0.1, or the rigctl port open to other
  computers (`RIGCTL_HOST`). The Icom LAN server has its own username and
  password.

On the Pi, in `/etc/piro/piro.env`:

```bash
LOGIN_PROXY=on
# Log out after this many minutes with no taps, clicks or keys
# (60 unless set; off for none).
#IDLE_LOGOUT_MINUTES=60
```

Leave `TLS_CERT_PATH` and `TLS_KEY_PATH` unset: the web server in front
does HTTPS. In oauth2-proxy's config:

```toml
upstreams = ["http://127.0.0.1:8080/"]   # PiRO's WS_PORT
pass_user_headers = true                  # the default: PiRO needs them
# The page shown after an idle logout must load without a login.
skip_auth_routes = ["GET=^/logged-out\\.html$"]
```

- **Idle logout.** With the login on, a browser with no taps, clicks or
  keys for an hour (`IDLE_LOGOUT_MINUTES`) shows a warning for the last
  minute, then closes its connection and goes to oauth2-proxy's sign-out
  (`IDLE_LOGOUT_URL`). That ends with a "Logged out" page. Its **Log in
  again** button goes back to PiRO through the login. If the person is
  still signed in to the club web site, they come straight back in.
- **An expired login.** When the WebSocket keeps failing, PiRO checks
  whether a login is needed. If so, it reloads the page, and the proxy
  shows its sign-in page.
- Don't forward the Icom LAN server ports to the internet unless you
  mean to: its own password is its only protection.
- If the proxy changes the `Host` header, set `ALLOWED_ORIGINS` to the
  address members browse to.

[`docs/login-wordpress.md`](docs/login-wordpress.md) is a step-by-step
guide for a WordPress site with the OpenID Connect Server plugin, with
oauth2-proxy and Caddy on the Pi. It includes a WordPress snippet
([`deploy/wordpress/piro-login.php`](deploy/wordpress/piro-login.php)) and
an oauth2-proxy config
([`deploy/oauth2-proxy.cfg.example`](deploy/oauth2-proxy.cfg.example)).

#### Other programs: the rigctl port

PiRO can answer the same commands as Hamlib's `rigctld`, so a logger or
other program can follow and set the radio while PiRO has it. Programs
that use Hamlib call this radio model "Hamlib NET rigctl" (model 2):
Log4OM, N1MM, CQRLOG, WSJT-X, fldigi, JS8Call and many more. It is
control only: no audio goes to the program.

It is off until you set `RIGCTL_PORT` (Hamlib's usual port is 4532) and
restart PiRO:

```ini
RIGCTL_PORT=4532
# Programs on other computers too (default: the Pi only):
#RIGCTL_HOST=0.0.0.0
# Let the programs key the radio (default: they can't):
#RIGCTL_PTT=true
```

In the program, choose the radio "Hamlib NET rigctl" and the network
server `127.0.0.1:4532` (or the Pi's address). In WSJT-X: Settings,
Radio, Rig "Hamlib NET rigctl", Network Server, PTT method CAT, Mode
Data/Pkt, Split Operation None.

What it does:

- **Frequency and mode**, read and set. PKTUSB and PKTLSB are USB and LSB
  with DATA mode on. Setting the mode PiRO already has changes nothing, so
  a program that sets it often doesn't reset the filter.
- **Passband**: the filter in use, shown as the IC-7300's factory width for
  it (FIL1, FIL2, FIL3). If you changed the filter widths on the radio, the
  number shown is the factory one. A width asked for picks the nearest
  filter.
- **Levels**: power (read and set), S-meter, SWR and ALC, read as the
  browser shows them.
- **PTT**, only with `RIGCTL_PTT=true`. Unkeying always works. PTT from a
  program is under the same 10-minute limit as the browser's, and released
  if the program disconnects. "Data PTT" (Hamlib's `T 3`) is refused unless
  the radio is in DATA mode, so it can't put the microphone on the air.
- Changes from a program go through the same checks as the browser's:
  while the radio is transmitting they are refused, and every browser
  sees them.

What it doesn't do: audio, VFO B and split, CW sending, and the other
Hamlib commands (they answer "not available", `RPRT -11`). Tested with
Hamlib 4.5.5's client here and 4.6.5's in CI. Up to four
programs can be connected at once.

**Audio for programs on the Pi.** PiRO keeps the radio's sound card open,
so a program on the Pi that needs it (WSJT-X, fldigi) can't have it at the
same time. To run one of those, leave `AUDIO_RX_DEVICE` unset: PiRO then
controls the radio without audio.

**Safety.** The port has no password, like PiRO itself. Keep the default
(the Pi only), or open it only on a network you trust. With `RIGCTL_PTT`
on and the port open to other computers, anything on that network can key
the radio.

#### Other programs: the Icom LAN server

PiRO can answer Icom's own network protocol, the one networked Icom radios
(the IC-7300MK2, IC-705, IC-9700 and others) and Icom's RS-BA1 server use.
A program written for it then connects to PiRO as if to a networked Icom
radio, whether the radio is on USB or on the LAN: wfview, Icom's RS-BA1
Remote Control, and others. Not every program has been tried; see below.

It is off until you set a port, a username and a password, and restart
PiRO:

```ini
ICOM_SERVER_PORT=50001
ICOM_SERVER_USERNAME=shack
ICOM_SERVER_PASSWORD=change-me-1
# The name programs show (default: the radio model):
#ICOM_SERVER_RADIO_NAME=IC-7300
```

It uses three UDP ports: the one you set (control), and the next two
(CI-V and audio). In the program, give the Pi's address, port 50001, and
the username and password.

**While a program has the radio, PiRO is paused.** PiRO stops everything it
is doing on the radio first: every mode such as FT8 or WSPR is turned off,
any transmission is stopped and its settings put back, and PTT is
released. Then the program has the radio to itself. Every browser shows a
banner saying who has it, and refuses every control with "Paused: ... has
control of the radio over the LAN." The rigctl port is refused too. The
browsers still show the frequency, mode and scope as they change. When the
program disconnects, PiRO takes the radio back and carries on. One program
at a time: a second is refused while the first has the radio.

What the program gets:

- **CI-V**: its commands go straight to the radio, and everything the radio
  sends goes straight back, including scope data. The radio's own USB echo
  is removed, as a networked radio doesn't echo.
- **Audio** (needs `AUDIO_RX_DEVICE`, or a radio on the LAN): received
  audio in the format and rate the program asks for, and its transmit
  audio to the radio. The formats are Icom's: 16-bit or 8-bit PCM or
  uLaw, mono or stereo, at 8 to 48 kHz. wfview's own Opus and ADPCM
  formats aren't offered; choose PCM or uLaw in wfview.

PiRO keeps two safety rules over the program:

- A transmission from it stops after 10 minutes, as for the browser: PTT,
  CW text, or the radio saying it is transmitting. PiRO sends PTT off and
  CW stop, and tells the browsers. Not tested on air.
- If the program disconnects, or stops answering for 15 seconds (a lost
  network, say), PiRO sends PTT off and CW stop, then takes the radio back
  with a confirmed release.

**Safety.** The protocol hides the password with a fixed character swap,
not encryption, and nothing it sends is encrypted. Use it only on your
home network or over a VPN, like PiRO itself. After five wrong passwords
an address is ignored for a minute.

**Tested** with wfview (November 2026), and with PiRO's own IC-7300MK2
client (`src/icom-lan/`) against a stand-in radio. Not yet tried with
RS-BA1 or other programs. Not tested on air.

#### Voice: SSB, AM and FM

Pick **SSB**, **AM** or **FM**, tap **Speaker**, and use **PUSH TO TALK**.
The microphone needs HTTPS, and the radio's **DATA OFF MOD** must be
MIC,USB or USB ([radio settings](#radio-settings)). Set **Mic** so your audio drives the radio
properly: tap the meter's title until it says **ALC**, then talk and watch
it.

PiRO sets the radio's USB audio levels to maximum when it starts, both in
Linux and in the radio (`CIV_MAXIMIZE_USB_LEVELS=false` leaves the
radio's alone). Check your transmit audio: on some radios full level may
be too much.

Two things help with a noisy band:

- **HamNoise** cleans up the received audio with a neural network trained
  on HF signals. It picks a CW or a voice model to suit the mode. See
  [HamNoise](#hamnoise-hamnoise-button).
- **Squelch** mutes the hiss between overs. See below.

Neither changes what the decoders hear: they always read the radio's own
audio.

##### Voice squelch

The **Squelch** button (beneath HamNoise) mutes the hiss between overs in
SSB, AM and FM. It is one setting for everyone, like HamNoise.

The radio's own squelch opens on level, so on HF it needs resetting as
the noise changes, and it opens on carriers and static crashes. PiRO's
listens for the pitch of a voice instead: the envelope of speech repeats
80 to 300 times a second as the voice's pitch wanders. Noise, a steady
carrier, CW and static don't do that, and two carriers beating together
do it at a pitch that never moves.
- It opens within about 0.2 s of a voice starting, and plays the audio
  0.3 s behind so the start of the over isn't lost.
- It stays open for 1.5 s after the voice stops, so it doesn't chop
  between words.
- In testing it opened on a synthetic voice 3 dB below the noise (in the
  receiver's bandwidth) and stayed shut at 10 dB below. Very weak stations may
  stay muted: switch it off for them.
- A new pair of carriers can open it for about a second before it works
  out they are a tone.
- In CW, with DATA mode on, or in FT8, FreeDV and the other digital modes,
  the button says **Paused** and all the audio passes.
- With HamNoise on, it judges HamNoise's cleaned-up audio.
- The decoders never see it: they read the radio's audio directly.
- Between overs nothing is sent to the browsers, which saves data on a
  phone.

It was tuned on a real 285 s recording of an SSB contact (with a weak
station, static crashes and AGC) and on synthetic audio. Not yet tried on
the air with PiRO; the Pi's CPU use is estimated from a desktop (about 2%
of a core there).

##### Speech to text (copy aid)

Tick **STT** (below the Filter button) to show received speech as text,
in a panel under the S-meter. It is a copy aid: something to glance at
when a word or a callsign is hard to catch. It is not a log, and nothing
is saved. It needs whisper.cpp set up on the server (see
[whisper.cpp](#whispercpp-stt-checkbox)), or a Deepgram key (see
[Deepgram](#deepgram-stt-in-the-cloud)); otherwise the panel says so.
Below, "Whisper" is whisper.cpp; with Deepgram the overs are found and
cut the same way, and each one takes well under a second.

- PiRO listens for speech with the voice squelch's detector (the pitch of
  a voice), and sends each over to Whisper when it ends: about 1.5 s after
  the speaker stops. The text appears a few seconds later (how long
  depends on the computer and the model). Whisper is told how long the
  over is, so a short over is quicker (Whisper otherwise works on 30 s
  every time).
- A long over is sent in pieces of up to 10 s (`STT_MAX_SEGMENT_SEC`) as
  it goes, so its text appears while the station is still talking, on the
  same line. Each piece is cut at the quietest moment of its last 2 s
  (usually a gap between words), and Whisper is given the text before it,
  so it carries on the sentence. A callsign spelled across a cut is still
  found. Shorter pieces mean text sooner, but a little less context for
  Whisper, and a word can still be split where nobody pauses.
- The status line shows the last over's length and how long it took, or
  "nothing kept" if Whisper heard no words worth showing.
- Each line starts with the UTC time the over began. Words Whisper wasn't
  sure of are grey. Callsigns spelled in the over ("Victor Kilo Three
  Tango Romeo") are added after it in letters, `[VK3TR]`.
- It works only in voice modes: SSB, AM and FM with DATA mode off and no
  app mode on, and FreeDV. The STT checkbox and panel show only in those
  modes. Left ticked in another mode, STT waits, hidden, and carries on
  when you go back to a voice mode. It pauses while you transmit (your own
  speech is never sent).
- In FreeDV, STT hears the decoded speech (what you hear from the
  speaker), not the modem tones.
- Every browser sees the same text, and the setting. STT is off by
  default, and turns off when the last browser leaves.

**What to expect.** Whisper was trained on clean speech. On a strong SSB
signal it copies well; near the noise it gets words wrong, and that is
when you need it most, so check by ear. On noise alone Whisper can make
up text ("Thank you for watching."). PiRO drops what Whisper's own rule
calls silence (likely not speech *and* unsure of its words) and text it is
known to invent, but some will get through. It is given a short QSO-like prompt (the phonetic
alphabet, "five nine", QTH, 73) so it expects radio talk.

With Deepgram, the same holds: strong signals copy well, weak ones less
so. Deepgram rarely makes up text from noise, but the same filters
apply. It is given keyterms instead of a prompt (see
[Deepgram](#deepgram-stt-in-the-cloud)), and it writes numbers as
figures ("Victor Kilo 3 Tango Romeo"); callsigns are still found.

**How far it has been tested.** PiRO's side was checked with synthetic
voices in noise and a stand-in for Whisper, and against a real
`whisper-server` (started, sent overs, stopped) loaded with whisper.cpp's
small test model, which answers but transcribes nothing. It has not yet
been tried with a real Whisper model or on air, so how well it copies SSB
is still to be seen. Deepgram support was checked against a stand-in for
its API (the request, the keyterms, the key, its answer), not yet against
the real service or on air.

##### Compressed audio for remote use

Mic packets must contain complete 16-bit sample frames and at most 500 ms
of audio. Invalid packets and playback errors raise an `audio-error` event;
later valid packets and radio controls keep working.

Full audio is raw 16-bit PCM: about 770 kbit/s each way at 48 kHz. That
is fine at home, but too much for most mobile data or a slow VPN. The
**Audio** button beside Speaker switches this browser between:
- **Audio: full**: raw PCM, as before.
- **Audio: Opus**: Opus at about 24 kbit/s each way (`AUDIO_OPUS_BITRATE`),
  16 kHz audio. The browser uses its built-in codec (WebCodecs): Chrome,
  Edge, Samsung Internet, Firefox on a desktop, and Safari 26 or later.
- **Audio: ADPCM**: 12 kHz ADPCM at 48 kbit/s, in plain JavaScript, for
  browsers without WebCodecs Opus (Firefox on Android, older Safari). A
  browser that can play Opus but not record it receives Opus and sends
  ADPCM; the button's tooltip says which.

Each browser chooses for itself, so a phone away from home can use Opus
while a tablet at home stays on full audio. A page opened by a home
address (192.168.x.x, 10.x.x.x, 172.16-31.x.x, `localhost`, a `.local` or
`.lan` name, or a name with no dots, like `piro`) starts on full audio;
any other address (a VPN such as Tailscale, or a domain name) starts
compressed. A choice made with the button is remembered by that browser.

Compressed audio plays 0.2 s behind, so short network delays don't break
it up. On any audio, if more than half a second more than that builds up
(after the network stalls), the backlog is skipped.

The server does the same at its end. If a browser's connection can't keep
up, the server stops sending it audio, scope and spectrum until it has
caught up (about a second of full audio waiting, or a few seconds of
compressed), so you hear a short gap rather than the band falling further
and further behind. Decoded text, pictures and the radio's settings are
never skipped. If this happens often, switch that browser to compressed
audio.

The decoders (FT8, CW, RTTY and the rest) always work from the radio's
full-quality audio on the Pi, whatever the browsers receive. Compression
only affects what you hear and what your microphone sends. Not tested on
air: speech sent compressed from a phone has not been checked on a real
transmission.

#### CW

In **CW** the PTT button becomes a CW panel.

**Paddle.** **DOT** and **DASH** work as an iambic paddle, at the speed in
the **WPM** box (15 to start); hold both to alternate. You hear a sidetone
in the browser straight away. The radio sends your keying a fixed moment
later (a quarter of a second, `CW_PADDLE_DELAY_MS`, plus the network's own
delay), with the dots, dashes and gaps exactly as long as you keyed them.
The server holds each element for that moment and replays it on its own
clock, so an uneven network doesn't change the timing; only a stall longer
than the delay stretches one gap. The delay can't be avoided over a
network, but the other station can't tell: what matters for CW is even
timing.

For the most exact timing, let PiRO key the radio through the USB cable's
key line:
1. On the radio: **Menu > Set > Connectors > USB SEND/Keying > USB Keying
   (CW)**: choose **DTR** (or RTS). It can't be the same line as USB SEND,
   which can stay OFF.
2. In `/etc/piro/piro.env`: `CW_KEY_LINE=dtr` (the same line), and restart
   PiRO.

PiRO then turns semi break-in on while you key (the radio only transmits
on the key with break-in on) and puts it back after. Without
`CW_KEY_LINE`, the paddle keys with CI-V PTT as before, timed the same way
but a few milliseconds less exactly. Over the home network you can lower
`CW_PADDLE_DELAY_MS` (to 100, say); on a poor mobile link, raise it.

Only one browser keys at a time. Keying stops when that browser
disconnects, and after 10 minutes of continuous keying. Not tested on air:
neither way of keying has been tried on a real transmission yet.

One thing to know with `CW_KEY_LINE`: Linux raises a serial port's DTR and
RTS lines whenever the port is opened. PiRO drops the key line in the same
moment, but with break-in left on the radio could send a click of carrier
when PiRO starts. Leave break-in off when you're not sending CW (PiRO turns
it on only while you key), and try it first into a dummy load.

For text you type, use CW text below: the radio's own keyer sends it.

**CW text.** Above the Dot/Dash buttons is a text box and **Send**. Type a message (or use the CQ it starts with) and press Send or
Enter: PiRO hands the text to the radio's own CW keyer (CI-V command `17`),
which sends it at the speed in the **WPM** box (6–48 WPM on the radio's
keyer). Because the radio does the keying, the timing is exact at any
speed, unlike the paddle. For each message PiRO:

* checks that the radio is in CW or CW-R;
* sets the keyer to the WPM box's speed;
* turns semi break-in on if it was off (the radio only transmits CI-V CW
  with break-in on);
* gives the keyer the text 30 characters at a time, retrying while the
  radio's buffer is full;
* waits until the radio has finished transmitting, then puts the keyer
  speed and break-in back as they were.

Send turns into **Stop** while it goes out, which stops the radio's keyer
at once. Every browser sees the progress. Letters, digits and
`/ ? . , : ' ( ) = + " @ -` can be sent; `^` joins the next two letters
into one prosign (`^AR`, `^SK`), as on the radio's own keyer memories.

After Stop or a radio error, PiRO reads back the transmit state before
putting speed and break-in back. If receive cannot be confirmed, it reports
the problem and keeps settings locked. It checks for receive in the
background and puts settings back once the radio has stopped. Changes
made at the radio while waiting are kept. This applies to USB and LAN.
The CW button stays **Stop** while receive is unconfirmed, so you can
retry the stop command.
Anything else is left out, and the status line says what was dropped.
Messages are limited to 300 characters and under 9 minutes. PTT isn't used,
so the 10-minute PTT cut-off doesn't apply; the length limit stands in for
it. Not yet tested on air.

**CW decoder.** In CW, a ticker under the S-meter shows the CW PiRO
decodes from the received audio. It uses DeepCW, a neural decoder, which
works on 5 to 20 s of audio at a time, so text arrives in bursts every few
seconds. Like any CW decoder it does well on clean signals and less well
on weak or noisy ones. It needs `AUDIO_RX_DEVICE` and a 64-bit OS on a Pi
(see [DeepCW](#deepcw-cw-3-decoder)). Two older decoders are still there
but hidden; see [CW decoders](#cw-decoders) in Part 2.

#### RTTY, JTTY, Olivia and Feld-Hell

The **TTY** button steps through six text modes:

1. The first click selects the radio's RTTY mode, and the button now reads **RTTY**.
   Selecting RTTY also tunes to the middle of the band's digital-modes segment
   in the WIA band plan (e.g. 14.091 MHz on 20 m; see the table below), and band
   buttons then do the same.
2. The next click switches to **JTTY**, and the button reads **JTTY**.
   Entering JTTY also tunes to the standard JTTY dial frequency for the current
   band (e.g. 14.090 MHz on 20 m; the list is the WSJT-X 3.3 beta's and is marked
   preliminary), and band buttons then go to each band's JTTY frequency.
3. The next click switches to **Olivia** (Olivia 8/250), and the button reads
   **Olivia**. Entering Olivia tunes to the band's Olivia calling frequency
   (e.g. 14.0715 MHz dial on 20 m), and band buttons then go to each band's.
4. The next click switches to **JS8** (see [JS8](#js8)), and the button
   reads **JS8**. Entering JS8 tunes to the band's JS8 frequency (14.078 MHz
   dial on 20 m).
5. The next click switches to **VARA** (see [VARA chat](#vara-chat)), and
   the button reads **VARA**. Entering VARA tunes to the band's VarAC
   calling frequency (14.105 MHz dial on 20 m).
6. The next click switches to **Feld-Hell**, and the button reads
   **Feld-Hell**. Entering Feld-Hell tunes so a signal on the band's Feld-Hell
   frequency (e.g. 14.063 MHz on 20 m) comes out at the audio tone (dial
   14.062 MHz with the default 1000 Hz tone), and band buttons then go to
   each band's.
7. The next click goes back to **RTTY**, and so on round.
8. Picking any other mode (LSB, USB, AM, FM, CW, FT8, FreeDV) puts the button
   back to **TTY**.

While a TTY mode is selected, a text box and a **Send** button replace the
PTT button (in VARA, Send works only during a QSO; in JS8 it sends from the next slot). Enter in the text box also sends. While a message is going out,
Send turns into **Stop**, which cuts the transmission short and releases PTT.
The Space bar does not key the microphone in these modes. The text box starts
with a CQ built from `STATION_CALLSIGN` (if set), and keeps whatever you
type when you switch between the modes.

**RTTY band frequencies.** RTTY has no calling frequencies, so PiRO starts
you in the middle of each band's narrowband digital segment from the WIA's
band plan (the WIA Technical Advisory Committee's
[HF digimodes paper](https://www.wia.org.au/members/bandplans/data/documents/TAC%20Band%20Plans%20-%20HF%20Digimodes%20170103.pdf)),
to tune around from. The radio's RTTY mode displays the mark frequency.

| Band | WIA digital segment (MHz) | PiRO tunes to (MHz) |
|---|---|---|
| 160 m | 1.800–1.810 | 1.805 |
| 80 m | 3.620–3.640 | 3.630 |
| 40 m | 7.040–7.060 | 7.050 |
| 30 m | 10.130–10.140 | 10.135 |
| 20 m | 14.070–14.112 | 14.091 |
| 17 m | 18.100–18.110 | 18.105 |
| 15 m | 21.070–21.125 | 21.0975 |
| 12 m | 24.920–24.930 | 24.925 |
| 10 m | 28.050–28.150 | 28.100 |

6 m has no segment in the paper, so its band button works as usual. The same
paper proposes moving 80 m to 3.570–3.600 MHz (where most of the world's
80 m RTTY is) and widening the 30, 17, 15, 12 and 10 m segments; the table is
`RTTY_FREQUENCIES` in `src/client/app.js` if the plan changes. Busy RTTY is
often elsewhere in the segment (on 20 m, 14.080–14.099), and keep clear of
the beacons at 14.100, 18.110, 21.150 and 24.930 MHz.

**RTTY** sends your text as audio-frequency-shift keying (AFSK): 45.45 baud,
170 Hz shift, with mark always the **higher** of the two RF frequencies, as
RTTY convention requires. The radio's own RTTY mode does not transmit audio
from USB (it keys FSK from its RTTY keying line, so on its own it would just
send a steady carrier). So when you press Send in RTTY, PiRO:

1. reads the frequency the radio shows in RTTY mode, which is the mark frequency;
2. switches to **LSB** with DATA MODE on below 10 MHz, or **USB** with DATA
   MODE on from 10 MHz up, and moves the dial so the mark lands exactly on
   that frequency;
3. keys PTT and plays the tones (on LSB, mark 2125 Hz and space 2295 Hz audio,
   dial 2125 Hz above the mark; on USB, mark 2295 Hz and space 2125 Hz audio,
   dial 2295 Hz below the mark; either way space ends up 170 Hz below mark);
4. puts the radio back in RTTY mode, with its filter, on the mark frequency.
   This also happens if you press Stop or something goes wrong.

The page keeps showing RTTY and the mark frequency throughout, and the status
line says which sideband was used. The "Reverse" tick-box swaps mark and space
for transmit as well as receive, and the radio's RTTY-R mode is kept reversed.
As with FT8, the IC-7300's DATA MOD setting must be USB for the audio to reach
the transmitter. Tested against PiRO's own decoder and a stub radio, not on air.

**RTTY receive.** In RTTY, a ticker under the S-meter shows the RTTY
decoded from the received audio. The scope marks the space tone with a
blue dashed line 170 Hz below your frequency. If a signal decodes as
nonsense, tick **Reverse**: RTTY stations don't all use the same polarity.

**JTTY** is a mode from WSJT-X 3.3 (beta): 4-tone Gaussian FSK at 31.25 baud,
no time slots, one to sixteen 1.9-second frames per message, with strong
error correction (a K=10 convolutional code and a CRC). Text is packed into
the fewest frames, so "CQ VK3TR CQ" takes one frame while free text takes
one frame per five characters. A message can be up to 80 characters. Selecting
JTTY puts the radio on USB with DATA MODE on, as FT8 does. Transmission starts
the moment you press Send, with the lowest tone at `JTTY_TX_FREQ_HZ` (1450 Hz
by default, so the signal sits around 1500 Hz). The **TX freq** box above the
text field sets the frequency for the next message.

**JTTY receive.** While JTTY is selected, a table under the composer lists
messages as they are decoded: UTC time, audio frequency, SNR and text. A line
shows in amber and grows frame by frame while the message is still arriving;
a lost frame shows as " ... ". The spectrum scope switches to the same 0-3 kHz
audio spectrum FT8 uses, with an amber marker at your transmit frequency;
click the spectrum, or tap a decoded line, to move that frequency onto a
station. Decoding happens on the Pi in a worker thread and
only runs while JTTY is selected and you are not transmitting. It searches
`JTTY_RX_LOW_HZ`..`JTTY_RX_HIGH_HZ` (by default the whole 200-2900 Hz
passband) plus two fixed channels around 1350 and 1650 Hz. The default `economy` effort keeps the load low on a Raspberry Pi 4;
see `JTTY_RX_QUALITY`.

The encoder and decoder are JavaScript ports of WSJT-X's; see
[`third_party/jtty/README.md`](third_party/jtty/README.md) for what was ported
and how both were checked against WSJT-X's own programs. The receiver is not
tested over the air, and, as with WSJT-X itself, noise can occasionally
produce a false decode.

**Olivia** is the 8-tone, 250 Hz-wide variant of
[Olivia MFSK](https://en.wikipedia.org/wiki/Olivia_MFSK), the most common
starting point on HF: 31.25 baud, each block of 64 symbols carrying three
characters with strong error correction, so text goes at about 1.5
characters a second and copies at around −14 dB S/N. It is compatible with
fldigi's Olivia 8/250. Selecting Olivia puts the radio on USB with DATA MODE on,
as JTTY does. The **Centre** box sets the audio centre frequency (1500 Hz by
default, `OLIVIA_FREQ_HZ`) used both for sending and for receiving; click the
spectrum to move it. Like fldigi, PiRO starts every transmission with the
short start tones at the band edges and ends it with stop tones. A message
can be up to 300 characters (about 3.5 minutes on air). Characters 128-255 are
sent with fldigi's 8-bit escape, and characters beyond that as ".".

**Olivia receive.** While Olivia is selected, the panel under the S-meter
shows received text as a running transcript, with your own transmissions
inline in amber, and a line giving the time, the S/N figure and how far the
signal is from the centre. The receiver searches 125 Hz either side of the
centre, so a station a little off frequency is still copied; **Tune to
signal** moves the centre onto it, so your reply goes out where that station
is. As with fldigi, text appears about four blocks (8 s) after it is sent,
because the receiver averages over several blocks before deciding.
Decoding runs on the Pi in a worker thread, only while Olivia is selected
and you are not transmitting.

PiRO filters out the junk characters fldigi prints with its squelch off, in
two ways. A block is only shown if its own S/N is strong enough, as well as
the averaged one, and blocks containing control codes that text never uses
are dropped. In testing that removed every false character from 1,000 s of
plain noise (fldigi printed 59 a minute) without losing any copy down to
−14 dB. A strong neighbouring Olivia signal just outside the search window
can still leave a stray character or two. Set `OLIVIA_SQUELCH=off` to get
fldigi's exact behaviour.

The Olivia modem is a JavaScript port of Pawel Jalocha's code in fldigi; see
[`third_party/olivia/README.md`](third_party/olivia/README.md) for what was
ported and how it was checked against a reference program built from
fldigi's own source. It has not yet been tested over the air.

**Feld-Hell** is the classic Hellschreiber mode: each character is drawn,
column by column, from a 7-dot-high font and sent by keying a single tone on
and off (17.5 columns a second, 122.5 baud, about 2.5 characters a second, a
signal some 350 Hz wide). There is no code to decode at the other end; the
receiver paints the tone as a picture and you read it, which is why
Feld-Hell copies through noise and fading that would garble a coded mode.
PiRO also reads the picture as text for you (see below).
Selecting Feld-Hell puts the radio on USB with DATA MODE on, as JTTY and
Olivia do. The **Tone** box sets the audio frequency (1000 Hz by default,
`HELL_TONE_HZ`), used both for sending and for receiving; click the spectrum
on a signal to move it there (to the nearest 10 Hz). Transmissions are sent
exactly as fldigi sends them, with its default font and 2 ms keying shape,
and begin and end with "...". A message can be up to 400 characters (under
three minutes); characters the font does not have are sent as a blank gap.

**Feld-Hell receive.** While Feld-Hell is selected, the scope's upper part
still shows the 0-3 kHz audio spectrum (with an amber marker at the tone),
but its waterfall becomes the received picture, scrolling in from the right
as it arrives. As in fldigi, each column is shown twice, one copy above the
other (the previous column under the current one): Feld-Hell has no synchronisation, so text drifts up or down the
picture, and this way a whole line of it is always in view. Text that slopes
means the other station's timing is slightly off; it is still readable.
The receiver listens about 150 Hz either side of the tone. It is cheap enough
to run on the Pi's main thread, and only runs while Feld-Hell is selected and
you are not transmitting.

**Feld-Hell text.** Below the picture, a **Feld-Hell text** panel shows what
PiRO reads from it. It matches the picture against the font fldigi (and
PiRO) send with, letter by letter, allowing for where each letter sits up or
down the picture and for slant, and prints what it reads about two seconds
behind the picture. Your own transmissions appear in amber, as in Olivia's
panel, and a browser opened later is sent the recent text. In tests through
PiRO's own transmitter and receiver, with random callsign-like text:

| Signal (S/N in 3 kHz) | 10 dB | 3 dB | 0 dB | −3 dB | −6 dB | −9 dB |
|---|---|---|---|---|---|---|
| Characters wrong | 0.6% | 0.3% | 1.3% | 5.5% | 33% | 95% |

Timing errors of ±0.1% (text sloping in the picture) make no difference.
To keep noise from being printed as letters, it waits for a run of good
matches before printing anything: no false characters were printed in five
minutes of noise alone. So on a weak signal it may print nothing, or only
part of it, while you can still read the picture. Trust the picture.

Limits:
* It only reads fldigi's default Feld-Hell font ("hell 12"). Another font,
  "wide" Hell (each column sent twice) or hand-sent Hell won't read.
* Several lower-case letters are drawn exactly like capitals in this font,
  so they read as capitals; the ones drawn differently (such as e and k)
  read as lower case.
* fldigi's opening "..." isn't printed: dots are too small to start the
  text, because noise fits them too easily. The closing "..." is.
* Deep fading loses the faded part, as it does for your eye.
* It costs a few percent of a Pi's CPU while Feld-Hell is selected. It has
  not yet been tested on real off-air signals.

The Feld-Hell modem is a JavaScript port of fldigi's; see
[`third_party/feldhell/README.md`](third_party/feldhell/README.md) for what was
ported and how the transmitter was checked against fldigi's own code. It has
not yet been tested over the air.

Transmit is refused if the radio is already transmitting. The usual PTT
watchdog (ten minutes) still applies.

#### JS8

**JS8** is the TTY button's fourth choice. It is
[JS8Call](https://github.com/JS8Call-improved/JS8Call-improved)'s
keyboard mode at **Normal** speed: 8-tone FSK, 50 Hz wide, in 15-second UTC
slots like FT8, with messages sent a frame (about 6 to 15 characters) a
slot. PiRO's receiver and transmitter are a JavaScript port of
JS8Call-improved 3.0's; nothing else needs to be installed. JS8Call's
other speeds (Fast, JS8 40, Slow, JS8 60) are not supported yet.

Selecting JS8 puts the radio on USB with DATA MODE on, and tunes to the
band's JS8 frequency, JS8Call's own list:

| Band | 160 m | 80 m | 40 m | 30 m | 20 m | 17 m | 15 m | 12 m | 10 m | 6 m |
|---|---|---|---|---|---|---|---|---|---|---|
| Dial (MHz) | 1.8435 | 3.578 | 7.078 | 10.130 | 14.078 | 18.104 | 21.078 | 24.922 | 28.078 | 50.318 |

Band buttons then go to each band's. Signals sit 300 to 2700 Hz above the
dial, mostly between 1000 and 2000 Hz.

**Receiving.** At the end of each slot the server decodes every JS8 signal
in the passband (in a worker; about a second on a PC, a few on a Pi). The
JS8 panel (under the S-meter) shows:
- the status line: listening, decoding, or how a message is going out,
  and your transmit offset;
- **CQ**, which sends `CQ CQ CQ` and the first four characters of
  `STATION_GRID` in the next slot;
- **Heard**: the stations heard (from their CQs, heartbeats and directed
  messages), newest first. Tap one to start a message to it;
- the band activity: one line per message, its frames joined in order
  (time, offset in Hz, S/N, text), as JS8Call's band activity shows them.
  A line still waiting for its next frame has an amber edge; a message
  to you a green one; your own messages are in amber. Tap a line to start
  a reply.

A browser that connects is sent the recent activity. S/N is as JS8Call
reports it, which reads about 7 dB lower than FT8's figures for the same
signal; JS8 Normal decodes down to about −26 dB on that scale.

**Sending.** Type a message and press **Send** (or Enter). The text goes
out in capitals, as JS8Call sends it:
- start it with a callsign to send it to that station: `VK2ABC SNR?`,
  `VK2ABC HELLO`, `VK2ABC 73`. JS8Call's directed commands (`SNR?`,
  `GRID?`, `INFO?`, `HEARING?`, `ACK`, `MSG`, `AGN?` and the rest) are sent
  as their compact codes;
- `@ALLCALL` (or a group such as `@JS8`) sends to everyone;
- anything else goes out as `VK2IO: your text`, so others know who sent it.

The message is cut into frames and sent one a slot from the next slot
boundary, at the **Offset** (the lowest tone, 300 to 2700 Hz; type it, or
click the audio spectrum). Each frame keys the radio for about 13 seconds.
**Send** becomes **Stop** while a message is waiting or going out; Stop
drops the rest and releases PTT at once.

Limits:
* 300 characters, and at most 40 frames (10 minutes on the air, the class
  licence's limit for a remotely controlled transmission). A longer message
  is refused; shorten it.
* No automatic replies and no heartbeats, ever. JS8Call answers some
  queries (`SNR?`, `GRID?`, `INFO?` and others) by itself; PiRO only shows
  them, and you reply if you choose to.
* Transmitting needs `STATION_CALLSIGN`; without it JS8 receives only.
* Leaving JS8, or the last browser leaving, stops a message being sent.

**PSK Spot.** The FT8 **PSK Spot** button is shown in JS8 too (the same
setting). While it is on, the stations a decode names as its sender (CQs,
heartbeats, directed messages) are reported to
[PSK Reporter](https://pskreporter.info) as mode "JS8", at the dial
frequency plus their offset, with their grid if they sent one.

**Timing.** Frames start 0.5 s into the slot, as JS8Call's do. PiRO allows
`VARA_AUDIO_LATENCY_MS` (500 ms by default) for the sound card's delay, so
it writes the audio at the slot boundary.

**How far it has been tested.** The port was checked against JS8Call's
code tables, and round trip: text to frames to audio, through simulated
noise, overlapping signals and timing errors, and back to text. On air
(30 October 2026), PiRO called CQ and worked VK2PKH, running
JS8Call 3.0.3, through a full QSO: S/N reports, INFO, free text both ways
and 73s. In the same half hour it decoded other stations' CQs,
heartbeats and directed messages from +2 to −25 dB (WW8O, in the USA, at
−25), between 500 and 2550 Hz. Only the Normal speed has been used. See
[`third_party/js8call/README.md`](third_party/js8call/README.md).

#### VARA chat

**VARA** is the TTY button's fifth choice. It is the VARA HF modem that
[VARA Chat](https://rosmodem.wordpress.com/) and
[VarAC](https://www.varac-hamradio.com/) use for keyboard QSOs. PiRO runs
[Xara](https://github.com/x0rro/xara), an open-source modem compatible with
VARA HF, compiled to WebAssembly, on the Pi. Nothing else needs to be
installed.

VARA works differently from the other TTY modes. You connect to one
station, and the two modems then exchange frames: each frame is
acknowledged, and anything lost is sent again. Text arrives complete or not
at all. The modem keys the transmitter itself, for its own frames and its
acknowledgements.

Selecting VARA puts the radio on USB with DATA MODE on, and tunes to the
band's VarAC calling frequency. Band buttons then do the same. These are
VarAC's own frequencies, used worldwide; check that they suit the band plan
before you call.

| Band | Dial frequency, USB (MHz) |
|---|---|
| 160 m | 1.995 |
| 80 m | 3.595 |
| 40 m | 7.105 |
| 30 m | 10.133 |
| 20 m | 14.105 |
| 17 m | 18.107 |
| 15 m | 21.105 |
| 12 m | 24.927 |
| 10 m | 28.105 |
| 6 m | 50.330 |

**The VARA panel** (under the S-meter):

- **Status**, at the top right: "listening (500 Hz)", "calling VK3ABC…",
  or in a QSO the other station, the link's S/N, its speed and any text
  still to send. It also shows "transmitting" and "channel busy".
- **CQ** sends a short CQ frame with your callsign, on the calling
  frequency. VARA Chat and VarAC users who are listening see it and can
  connect to you there. (It names no slot, as a VarAC CQ does; see below.)
- **Callsign** and **Connect** call a station. While calling, Connect
  reads **Stop**; in a QSO it reads **Disconnect**.
- **QSYD** and **QSYU**, right of CQ, move 750 Hz down or up (one VarAC
  slot). Off the calling frequency, the status line says how far
  ("calling freq +1.5 kHz"). Outside a QSO they move your radio. In a QSO
  they ask the other station to move with you, as VarAC's QSY does (see
  below); they come on once the other station has said it is ready to QSY,
  and are off while a QSY is under way.
- **Heard** lists the stations heard calling CQ, and VarAC beacons,
  newest first. A VarAC CQ shows its slot ("F6JON +750"), a beacon reads
  "beacon". Tap one to put its callsign in the box; its tooltip gives the
  S/N and the time, and for a VarAC beacon its locator and what it offers
  (VMail, email, AI, BBS).
- **The conversation**: received text in white, your own in amber, and
  PiRO's notes about the link ("Connected to VK3ABC (500 Hz)") in grey.

In a QSO, type a line and press **Send** (or Enter).

**Answering a VarAC CQ.** VarAC sends its CQ on the calling frequency,
then waits for an answer about 2 minutes on a "slot": 750 to 3750 Hz above
or below. The slot is the CQ callsign's suffix: F6JON-11 is F6JON waiting
750 Hz up, -12 1500 Hz up and so on to -15; -1 to -5 are 750 to 3750 Hz
down; -9 is a beacon, not a CQ. PiRO reads this for you. Tap the CQ in
Heard, then **Connect**: PiRO moves to the slot and calls the plain
callsign (F6JON). When the QSO ends, or no one answers, it goes back to
where it was. After the 2 minutes the caller has left the slot, so Connect
then calls from the calling frequency instead.

**Talking to VarAC.** VarAC sends each message as its length, a space,
then the text in UTF-8, and puts tags in the text. PiRO does the same:
- On connecting, each side sends an opening report: "de VK2IO <R+05>", the
  S/N it hears the other at. PiRO sends yours, and shows theirs as "F6JON
  reports your signal at +5 dB".
- `VARA_NAME`, `VARA_QTH` and `STATION_GRID` (if set) follow it, as
  VarAC's name, QTH and locator.
- Tags the other station sends are put into words (name, QTH, locator,
  "is closing the QSO"); tags PiRO doesn't know are shown as they are.
- **Disconnect** first sends VarAC's goodbye (`<DISC>`), then ends the
  link once it has gone.
- **On the calling frequency** VarAC sends no reports. The station that
  was called says it is ready to QSY (`<Q>`, or `<AWQ>` if its operator
  is away), and the caller asks to move the QSO to a slot. PiRO does the
  same: called there, it sends `<Q>`. Calling there, once the other
  station is ready, it asks it to move by itself, as VarAC does: to the
  first slot (+750, −750, +1500, −1500 Hz … ±3750) that no VarAC CQ has
  been heard waiting on in the last 15 minutes. Once a QSY has finished
  (or failed), QSYD/QSYU ask for another.
- **QSY in a QSO** is VarAC's handshake. PiRO follows a request from the
  other station (`<QSYF>` with a frequency, or `<Q:225>`, i.e. +2250 Hz):
  once its modem has acknowledged it, the radio moves, waits for `<TL>`
  ("I've arrived"), replies `<QSYR>`, and each side sends its report on
  the new frequency. Asking works the other way round: `<Q:75>` (+750 Hz,
  the form stock VarAC sends), move once
  it has been delivered, `<TL>`, then wait for `<QSYR>`. Each step is given
  a minute; the status line shows how far it has got. A request for more
  than 4 kHz away isn't followed. When a QSO that was moved off the calling
  frequency ends, PiRO goes back to it, as VarAC does.
- **Beacons and notices:** VarAC's beacons, which carry the station's
  locator and what it offers, are listed in Heard and noted ("Beacon from
  OH8XAT (KP10RQ; offers VMail, email, AI, BBS)"). Its VMail notices are
  noted too ("OH8XAT has VMail waiting for HB9FIH").
- **Times:** everything heard outside your own QSO (CQs, beacons, VMail
  notices, broadcasts) starts with the UTC time it was heard, e.g.
  "12:15Z CQ from W7BTM (…)". Notes about your own link (Calling,
  Connected, QSY) and the chat itself have no time. PiRO can't collect
  VMail yet.
- A station that sends plain text instead (VARA Chat, probably) is shown
  as it comes, and from then on PiRO answers it in plain text too.

These formats come from [hfmodem](https://hfmodem.ssj.lol/) by Saul St
John, W9SSJ, which worked them out from recordings of VarAC on air. See
[`third_party/hfmodem/README.md`](third_party/hfmodem/README.md).

**PSK Spot.** The FT8 **PSK Spot** button is shown in VARA too (the same
setting). While it is ticked, every station heard is reported to
[pskreporter.info](https://pskreporter.info/): each CQ and beacon, and the
station you connect to, with the S/N the modem measured, at the dial
frequency plus 1500 Hz (VARA's centre). The mode is "VARAC", the name
VarAC's own reports use, so on the map they appear with VarAC users'
(choose VARAC in the mode list). Reports go out in a batch every 5
minutes, with FT8's. It needs `STATION_CALLSIGN`. (Before v117 the mode
was "VARA", so those reports are listed apart from VarAC's.)

**Other stations can call you.** While VARA is selected the modem listens,
answers a call by itself, and keys the radio. Leave VARA selected only while
you are there. Picking another mode, or the last browser leaving, ends VARA;
a QSO still open is dropped without a goodbye (no `<DISC>`), so press
Disconnect first.

**Speed.** The modem runs unregistered, as VARA HF does without a licence
key. At 500 Hz a short line takes about 10 to 15 seconds to arrive.

**Limits.**
* No single transmission may last more than 30 seconds (VARA's frames last
  a few seconds). A longer one is stopped.
* A QSO with nothing sent or received for 10 minutes is disconnected.
* The usual PTT watchdog (ten minutes) still applies.
* VARA needs `STATION_CALLSIGN`, and audio at 48 kHz (the default).
* Not yet: calling CQ on a slot as VarAC does (PiRO's CQ stays on the
  calling frequency), choosing a free slot by itself, sending beacons,
  VMail, BBS and file transfer.

**Bandwidth.** `VARA_BW` sets it: 500 Hz (the default, used on the VarAC
calling frequencies), 2300 or 2750 Hz. Both stations must use the same.

**Audio delay.** VARA's acknowledgements must arrive in time, so the modem
must know how far its transmit audio lags. `VARA_AUDIO_LATENCY_MS` (500 by
default, the usual sound-card buffer) tells it. If calls never connect,
see [Troubleshooting](#troubleshooting).

**How far it has been tested.** Receiving is checked against real VarAC
traffic: recordings of 14.105 and 7.105 MHz from public KiwiSDRs (October
2026), which PiRO's modem decodes as VarAC sends it (beacons from 15
stations, VMail notices, a broadcast to ALL, CQ frames). The same
recordings show VarAC's sequence on the calling frequency (`<Q>` or
`<AWQ>`, then `<Q:n>`, `<QSYR>` and the reports on the slot), which is
what PiRO does. On air (28 October 2026), PiRO called ZL2TNB, running
VarAC, on 14.105: it connected, ZL2TNB answered `<AWQ>`, PiRO moved the
QSO to 14.10575 by itself, both sent reports (ZL2TNB heard PiRO at
+10 dB), chat text was exchanged, and PiRO went back to 14.105 after.
Beyond that one QSO, transmitting has only been tested between two PiRO
stations through a simulated channel; not yet with VARA Chat. Xara's author reports testing
Xara against VARA HF 4.9.0. See
[`third_party/xara/README.md`](third_party/xara/README.md).

#### FT8 and FT4

**DIGI** selects FT8. Press it again for FT4, and again for WSPR. PiRO
puts the radio on USB with DATA MODE on, and tunes to the band's FT8 (or
FT4) frequency. Band buttons then go to that mode's frequency on each
band.

- The band-activity table lists what is decoded each 15-second slot (7.5 s
  in FT4): UTC, time offset (dt), audio frequency, SNR and the message. The scope shows the
  0 to 3 kHz audio, as in WSJT-X.
- The composer below it holds the next message. It starts with a CQ made
  from `STATION_CALLSIGN` and `STATION_GRID`. **Send** transmits it at the
  start of the next slot.
- **Guided QSOs.** Tap a CQ in the table, or call CQ and wait for an
  answer. PiRO then fills in each reply the exchange needs (grid, report,
  acknowledgement, RR73 or 73) as the other station's messages are
  decoded. The QSO's lines are highlighted. Replies go out on the other
  station's frequency. By default PiRO only suggests -- you press Send for
  each message -- unless **Auto** is on (below).
- **Auto.** The **Auto** button beside Send (amber when armed) transmits the
  guided-QSO replies for you, so you don't press Send for each one. You still
  start each QSO -- tap a station, or call CQ -- and Auto then runs the
  exchange to completion, timing each reply to its slot; the sequencing is
  done on the server, so it stays reliable even over a remote link. Call CQ
  with Auto on and PiRO answers whoever comes back (the strongest in a
  pileup) and re-sends your CQ up to `FT8_AUTO_CQ_REPEATS` times (default 5;
  `0` to only watch) if no one answers -- the status line shows the attempt,
  e.g. `2/5`. Reload the page or briefly lose the link and the QSO is picked
  back up; if no browser returns, PiRO disarms Auto so it never transmits
  unattended. Click Auto again for manual Send.
- **Transmit frequency.** Tap the spectrum to choose it (to the nearest
  50 Hz). It starts at 1500 Hz and stays where you put it until you
  reload the page.
- **Someone calling you.** When a message to your callsign is decoded
  (`VK3TR K1ABC FN42`, also `VK3TR/P` or `<VK3TR>`), every browser in FT8
  plays three rising notes and shows it in amber. Each caller chimes once,
  until they have been quiet for 2 minutes. CQs and other QSOs never
  chime. A browser only plays sound once the page has been tapped.
- Tick **PSK Spot** to send what you decode to
  [PSK Reporter](https://pskreporter.info).

Two things must be right for FT8 to work:

- The Pi's clock. Check `timedatectl` shows "System clock synchronized:
  yes".
- On an IC-7300, Menu > Set > Connectors > MOD Input > **DATA MOD** must be
  **USB**. PiRO can't change this over CI-V. Without it the radio keys up
  but sends nothing. See [step 5 of Installing PiRO](#radio-settings).

#### WSPR

WSPR is the third choice of the **DIGI** button: FT8, then FT4, then WSPR,
then FT8 again. It puts the radio on USB with DATA MODE on and tunes to the
band's WSPR frequency (for example 7.0386 MHz on 40 m and 14.0956 MHz on
20 m). Band buttons then go to that band's WSPR frequency. The WSPR signals
are 1400-1600 Hz up; the spectrum marks that window.

WSPR runs in 2-minute slots that start on even UTC minutes. PiRO decodes
every slot it isn't transmitting in. The decoder is WSJT-X's `wsprd`,
ported to JavaScript (`src/audio/wspr-rx.js`); see
`third_party/wsjtx-wsprd/README.md`. It runs in a worker thread and takes a
few seconds per slot. The spots are listed newest first (time, SNR, time
offset, frequency, callsign, grid, power in dBm; tap-and-hold a row for the
drift). Every browser sees the same list, and a page that opens later gets
the recent spots.

Spots go to wsprnet.org after each slot, the way WSJT-X sends them (a
"wsprstat" report when nothing was heard). PiRO sends them over HTTPS; if
wsprnet.org doesn't accept HTTPS, it uses plain HTTP, as WSJT-X does, and
says so once in the log. This needs `STATION_CALLSIGN`
and `WSPR_GRID` (or `STATION_GRID`); `WSPR_UPLOAD=off` turns it off. The
panel shows whether the last upload worked.

While WSPR is on, the **Power** menu offers 1-5 W, and the radio is held at
5 W or less (checked again before each transmission). The power from before
is put back when you leave WSPR.

Tick **Transmit** to transmit too. About one slot in five is then picked at
random, never two in a row, as WSJT-X does with "Tx Pct 20"; the panel says
when the next one is. A transmission starts 1 s into its slot and lasts
110.6 s. It sends `STATION_CALLSIGN`, the first 4 characters of the grid and
the radio's power in dBm (1 W is 30, 2 W is 33, 3-5 W are 37). The transmit
audio frequency is 1500 Hz unless you change it (1410-1590 Hz, in the box
or by tapping the spectrum). WSPR transmits only a plain callsign of up to 6
characters, so not one with a `/`. Transmit stops when the last browser
leaves. Unticking Transmit, or leaving WSPR, stops a transmission straight
away. Not tested on air.

**Unattended receive** (`WSPR_UNATTENDED=on`, off by default): 10 minutes
after the last browser disconnects, PiRO tunes the radio to the WSPR
frequency of the band it is on (20 m if it isn't near one), on USB with
DATA on, and receives and uploads spots by itself. It never transmits then.
Every 6 minutes (three slots; `WSPR_BAND_MINUTES` changes this) it moves
on to the next band: 160, 80, 40, 30, 20, 17, 15, 12, 10 and 6 m, then
round again. `WSPR_SKIP_BANDS` leaves bands out (for example
`160m,6m` for an antenna that doesn't suit them), and `WSPR_BAND_CYCLE=off`
keeps it on the one band. Each slot is decoded and reported on the band it
was heard on.

Straight after each band change it starts the radio's antenna tuner (the
same as the Tune button). This is the only time unattended WSPR transmits:
a tuning carrier for a few seconds, before receiving starts on the new
band. Tuning has its own limit: if the radio still reports tuning or
transmitting after 15 s, PiRO switches the tuner off, which ends the tune,
sends PTT off, and switches the tuner back on. A browser that connects
during a tune waits for it to finish before the radio is put back. Not
tested on air. When a browser connects, it stops
and puts the frequency, mode and DATA mode back.

#### Current conditions

The **Current conditions** link to the right of "Band" opens a window with
a table: **Band**, **My QTH** and **Local area**, one row per WSPR band
(160 m to 6 m). Each cell is tagged by range, how far the stations heard
were: the farthest spot of each station, and of those the 80th percentile,
so one freak spot doesn't decide it.

| Tag | Range |
|---|---|
| Great | 10,000 km or more |
| Good | 5,000 km or more |
| Average | 2,500 km or more |
| Bad | 1,000 km or more |
| Dismal | less than 1,000 km, or nothing heard |

- **My QTH** comes from the WSPR spots PiRO decoded itself in the last 90
  minutes: while you run WSPR, or from unattended receive and its band
  cycle (which visits every band about once an hour). A band PiRO listened
  to and heard nothing on is Dismal. A band it hasn't listened to is N/A.
- **Local area** comes from the spots of every WSPR reporter in your
  4-character grid square and the 8 squares around it (a 3 x 3 block
  centred on your square), in the last 60 minutes. These are wsprnet.org's
  spots. wsprnet.org has no open query interface, so PiRO reads them from
  [wspr.live](https://wspr.live), a free public copy of the wsprnet.org
  database. It asks at most every 10 minutes, and only when the window is
  opened. A band with no spots is N/A. This column works without WSPR
  running, but needs the Pi to have internet access.

Under each tag is the range, the number of stations heard and, for the
local area, the number of reporters. Both columns use `WSPR_GRID` (or
`STATION_GRID`); without one, everything is N/A. The window's note gives
the squares, the time windows and when the local area was last fetched.

#### FreeDV

**FreeDV** selects RADE digital voice (it reads **RADE V1** while on). It
needs the `rade_c` programs installed: see [FreeDV RADE](#freedv-rade).
PiRO puts the radio on the usual sideband for the frequency, with DATA MODE
on. There are no FreeDV calling frequencies, so it stays where you are.

Talk with **PUSH TO TALK** as usual: PiRO turns your voice into the RADE
signal, and decodes received RADE back into speech for your speaker.

**FDV Spot** reports your station to the [FreeDV Reporter](https://qso.freedv.org)
map, with the status message you **Set**. It needs `STATION_CALLSIGN` and
`STATION_GRID`. `FREEDV_REPORTER_ENABLED=0` turns reporting off altogether.
`RADE_TX_GAIN` sets the transmit drive: adjust it with the radio's power
meter and ALC.

#### Pictures: SSTV, EasyPal and Radiofax

The **Image** button selects SSTV on the first press, EasyPal on the
second and Radiofax on the third (then SSTV again).

##### SSTV

The **Image** button's first press turns on SSTV (slow-scan television). It puts the radio
on the band's usual sideband (LSB below 10 MHz, USB above; DATA MODE only
while sending) and tunes to the band's SSTV frequency. Band buttons then do
the same:

| Band | Frequency (MHz) | Sideband |
|---|---|---|
| 40 m | 7.171 | LSB |
| 20 m | 14.230 | USB |
| 15 m | 21.340 | USB |
| 10 m | 28.680 | USB |
| 6 m | 50.950 | USB |

The usual 160 m (1.890 MHz) and 80 m (3.730 and 3.845 MHz) frequencies are
outside the Australian allocations, so on those bands, and on 30, 17 and
12 m, which have no usual SSTV frequency, the band buttons tune as normal.
The table is `SSTV_FREQUENCIES` in `src/client/app.js`.

The PTT button stays the ordinary voice PTT (for talking about the
pictures); pictures are sent with the panel's Send button (below). The
scope shows the 0-3 kHz audio spectrum with faint lines at 1200 Hz (sync),
1500 Hz (black) and 2300 Hz (white) to tune by.

The receiver waits for the VIS header that starts every SSTV picture, which
names its mode, and handles 25 modes: Martin M1-M4, Scottie S1, S2 and DX,
Robot 36, 72, 24 and the black-and-white 8, 12 and 24, PD 50, 90, 120,
160, 180, 240 and 290, Wraase SC-2 120 and 180, and Pasokon P3, P5 and P7.
It measures how far the signal is from the standard tones from the header
(so it copies a station up to about 150 Hz off), and its frequency
measurement gets more averaging as the signal gets noisier. The picture
panel under the S-meter fills in line by line as the picture arrives, with
the mode, line count and offset above it. When the picture ends, the
receiver finds the sync pulses' slope, which is how far the other station's
sound card clock is off, and redraws the picture straight. It then joins
the strip of recent pictures (the last 12, kept by the server, so another
browser or a reload sees them too).

* **Stop** ends the picture now and keeps what has arrived. A picture also
  ends by itself if the sync pulses stop for 12 lines (the signal has gone),
  and when you transmit.
* **Save** downloads the picture shown as a PNG, at its own resolution.
* Tap the picture to open it full size (pinch to zoom; tap again to close).
  Thumbnails show older pictures.
* Set `SSTV_SAVE_DIR` to have the server save every picture there as well.

Picture sizes are 320 × 256 for Martin, Scottie, Wraase and PD 50/90,
320 × 240 for Robot, 512 × 400 for PD 160 and 640 × 496 for PD 120/180/240
and Pasokon (800 × 616 for PD 290). On a phone the panel is about 360-430
points wide, which on a 2-3× screen is at least as many pixels as the
picture has.

The receiver is a JavaScript port of slowrx by Oona Räisänen OH2EIQ (ISC
licence); see [`third_party/sstv/README.md`](third_party/sstv/README.md)
for what was ported, the differences, and how it was checked (including
against audio from PySSTV, an independent encoder). It runs in a worker
thread, only while SSTV is selected and you are not transmitting. Not yet
tested over the air. The picture drawn while it arrives is not yet
slant-corrected, so from a station whose sound card is well off it leans
until it is redrawn at the end.

**Sending a picture.** Under the received pictures, **Camera** opens the
phone's camera (on a computer it opens a file chooser) and **Choose image**
picks an existing picture. The picture appears at the size and shape that
will be sent (320 × 256 for the default Scottie 1), filling the frame:

* **drag** it to choose what is shown, and **pinch**, scroll or use **Zoom**
  to get closer;
* the **callsign** (from `STATION_CALLSIGN`, editable) and an optional
  **second line** (for example a report, "UR 595", or a locator) are drawn
  in white with a dark outline on a translucent box, in the **corner** you
  choose. The tag is made as large as fits within half the picture's
  width and half its height, box included (160 × 128 pixels
  at most in Scottie 1);
* **Send** shows the mode and how long it takes (about 1 minute 56 seconds
  for Scottie 1 with the IDs). What is in the preview is exactly what is
  sent.

Sending works as for RTTY: the Pi encodes the picture (in a worker thread),
turns DATA MODE on so the radio takes USB audio, keys PTT, plays it, and
puts everything back afterwards, including if you press **Stop**. After the
picture come the **FSK ID** (the callsign as the short 1900/2100 Hz burst
that MMSSTV, slowrx and similar programs show as the sender's call) and a
**CW ID** ("DE" and the callsign at 20 WPM, 800 Hz). The sent picture joins
the strip, marked as sent.

While a picture is being prepared and sent, a progress box under **Send a
picture** shows the time sent and the total (for example `0:42 / 1:57`), a
bar marked where the picture ends and the IDs begin, what is going out now
(`VIS header`, `Picture · line 112 of 256`, `FSK ID`, `CW ID`) and the time
left, with a **Stop** button. The picture also fills in on the SSTV screen
above as it goes out, the part not yet sent dimmed, with a green line where
it has got to. Every browser connected to PiRO shows this, including one
opened part-way through, so a transmission started on one phone can be
watched or stopped from another.

The mode is set on the Pi with `SSTV_TX_MODE` (Scottie 1, `S1`, by
default; any of the receiver's mode ids, e.g. `M1`, `R36`, `PD120`).
SSTV is a full-power tone for one to four minutes, much harder on the
radio than voice: set `SSTV_TX_POWER_W` to send at lower power (it is put
back afterwards), or turn the power down yourself. `SSTV_FSK_ID=off` and
`SSTV_CW_ID=off` leave out the IDs; with no `STATION_CALLSIGN` there are
none. The usual 10-minute PTT cut-off still applies.

The encoder follows N7CXI's mode specifications: for Martin 1, Robot 36
and PD-120, its tones match PySSTV's, an independent encoder, to within a
few hertz throughout; Scottie modes include the starting sync pulse the
specification calls for. Sending has been tested with PiRO's own receiver
and a stub radio, not on air.

##### EasyPal

The **Image** button's second press turns on **EasyPal** receive: digital
SSTV as EasyPal and QSSTV send it (HamDRM, a form of Digital Radio
Mondiale). The picture is sent as a file (usually JPEG or JPEG 2000) over
an OFDM signal about 2.4 kHz wide. PiRO receives and sends it.

- The radio goes to **USB**, on the band's EasyPal (digital SSTV) calling
  frequency if it has one: 7.173 MHz (40 m), 10.144 MHz (30 m), 14.233 MHz
  (20 m) or 21.337 MHz (15 m), as commonly listed. On other bands it stays
  where it is. The band buttons do the same while EasyPal is on. EasyPal is
  always USB: a USB signal heard on LSB is a mirror image and won't decode.
  The audio spectrum
  replaces the RF scope; a signal tuned right fills the space between the
  two guide lines (400 and 2750 Hz). The receiver copes with a mistuning of
  a few hundred hertz and shows it.
- Like Radiofax, EasyPal turns the radio's **NR** and **auto notch** off and
  selects **FIL1**, and puts them back when you leave
  (`EASYPAL_RADIO_SETUP=off` stops this). NR upsets the phase of the
  carriers, and the auto notch attacks the pilot tones.
- The panel shows what the receiver hears: the mode (A, B or E), the
  bandwidth, the QAM, the S/N, the sender's callsign and how many segments
  of the file have come. While a plain JPEG comes in, its top part is shown
  as it grows. When the file is complete it is shown, described, and added
  to the strip of recent ones (the last 8, for pages that open later). Tap
  the picture for full size; **Save** saves the file (a JPEG 2000 picture
  as the JPEG it was shown as, at most 1600 pixels across; `EASYPAL_SAVE_DIR`
  keeps the original).
- Files sent with Reed-Solomon protection (EasyPal's and QSSTV's `.rs1` to
  `.rs4`) are put back together when some segments are lost, once enough
  have arrived. A plain file needs every segment.
- `EASYPAL_SAVE_DIR` also saves every file, as it was sent.

The receiver is a JavaScript port of QSSTV's, run in a worker thread on
the server: 1 to 2% of a desktop CPU core (measured), so a few percent of a Pi's. It was checked against QSSTV's own
receiver on signals made by QSSTV's own transmitter, in all 72 mode
combinations and with noise, mistuning, clock errors, echoes and fading;
see [`third_party/qsstv-drm/README.md`](third_party/qsstv-drm/README.md).
A recording of a real EasyPal transmission found online (mode A, 64-QAM, a
10-megapixel JPEG 2000 photo sent with Reed-Solomon) decoded completely.
Not tested yet on a signal PiRO receives off air.

###### Sending

Under the EasyPal picture, **Send a picture** offers **Camera** (the
phone's camera) and **Choose image**.

- The whole picture is sent, keeping its shape, fitted within 800 x 600.
  You can put your callsign (and a second line) in a corner, as for SSTV.
- **Send** shows the settings and the longest it will take. The server
  then makes the picture fit that time: it picks the best JPEG quality
  that fits (30 to 90), and makes the picture smaller if even quality 30
  is too big. It is sent as a JPEG, with Reed-Solomon protection
  (`.rs2` by default), named `CALL-YYYYMMDD-HHMMSS` (UTC).
- PiRO puts the radio in **DATA MODE** (and confirms it), sets the
  power if `EASYPAL_TX_POWER_W` is set, keys PTT and sends. Afterwards it
  puts the power and DATA MODE back. The radio must be on USB.
- Every browser shows the progress, the picture going out and a **Stop**
  button. A sent picture is added to the strip, marked "Sent".
- Sending stops if the last browser disconnects. The 10-minute PTT limit
  applies, and `EASYPAL_TX_SECONDS` can't be more than 540.

The settings are fixed on the Pi, as SSTV's mode is: `EASYPAL_TX_MODE`
(B), `EASYPAL_TX_BANDWIDTH` (2.5 kHz), `EASYPAL_TX_QAM` (16),
`EASYPAL_TX_PROTECTION` (high), `EASYPAL_TX_INTERLEAVE` (short),
`EASYPAL_TX_RS` (rs2) and `EASYPAL_TX_SECONDS` (90). The callsign sent in
every frame is `STATION_CALLSIGN`. Mode B, 16-QAM, high protection sends
about 290 bytes a second; the start and end of each transmission add
about 16 s. Guide, for mode B, 16-QAM and RS2:

| Time allowed | JPEG size | A photo is sent at about |
|---|---|---|
| 90 s | 15 kB | 430-550 pixels across |
| 120 s | 22 kB | 520-640 pixels across |
| 180 s | 34 kB | 640-800 pixels across |

The transmitter is a JavaScript port of QSSTV's. Its audio was checked
against QSSTV's own transmitter with the same file: the same frames, and
the same samples to within 2 parts in 32768, in modes A, B and E, both
interleaves and all three QAMs; QSSTV's receiver decodes it. Fitting the
picture and making 90 s of audio takes about 1.5 s on a desktop; expect
several seconds on a Pi (not measured).

**Tested on air** once, on 25 October 2026: a picture sent with the
defaults from an IC-7300 on 28.690 MHz was recorded on a KiwiSDR
(vk3jst.ddns.net) and decoded completely, at about 9 dB S/N. 42 of its
176 segments were lost and put back by Reed-Solomon. The first 22 s of
the recording is a test fixture. EasyPal itself has not been tried, but it uses the same
format.

##### Radiofax

The **Image** button selects SSTV on the first press, EasyPal on the
second and **Radiofax** on the third (then SSTV again). Its label reads
"SSTV", "EasyPal" or "Fax" while one is on. Radiofax receives HF weather charts: frequency-modulated audio around
1900 Hz (black 1500 Hz, white 2300 Hz), 120 lines a minute, IOC 576, 1810
pixels a line. That is what the Bureau of Meteorology sends. It receives
only, on USB with DATA MODE off.

While Radiofax is on, the chart coming in is drawn where the spectrum
usually is, newest line at the bottom; tap it to open it full size. Below
the spectrum, the Radiofax panel shows what the receiver is doing, and has
**Start now**, **Stop** and **Save** buttons and the last few charts.

Below the S-meter are buttons for the VMC (Charleville, Qld) and VMW
(Wiluna, WA) frequencies, in order of their broadcast hours (UTC, from the
Bureau's technical guides). The ones not on the air now are dimmed, and
the one the radio is on is lit. A button tunes the radio 1.9 kHz below the
listed frequency, on USB, so the signal's centre is at 1900 Hz. Entering
Radiofax tunes the first button on the air now, unless the radio is
already on one of them.

Entering Radiofax also sets the radio up for fax: **NR off**, **auto notch
off** and **FIL1** (its widest filter). NR smears every quick black/white
change, so thin vertical lines vanish and text strokes come out hollow;
the auto notch attacks steady tones, which is what a white or black area
is. Leaving Radiofax (or the last browser closing) puts back whatever was
changed, unless you changed it yourself in the meantime; the filter is
only put back if the mode is still the same. `FAX_RADIO_SETUP=off` turns
this off.

| Station | Frequency (kHz) | Hours (UTC) |
|---|---|---|
| VMC, VMW | 5100, 7535, 10555, 11030, 13920, 15615 | all day |
| VMC | 2628 | 09-19 |
| VMW | 5755 | 11-21 |
| VMC | 20469 | 19-09 |
| VMW | 18060 | 21-11 |

How a chart is received:
- The start signal (black and white alternating at 300 Hz for 5 s) starts
  a chart.
- About 30 s of phasing lines follows: black, with one white pulse at the
  start of each line. PiRO lines the chart up on the pulse. It also
  measures how far the pulse drifts from line to line, which is the
  difference between the sender's clock and the Pi's sound card. Each line
  is then made that much longer or shorter, so the chart isn't slanted. The
  measurement is shown as "clock ±N ppm".
- PiRO looks for phasing lines all the time, so a chart still lines up if
  its start signal was missed, or if **Start now** was pressed during the
  phasing.
- A few phasing lines spoilt by noise (a static crash, a fade) don't end
  the phasing: it takes three bad lines in a row. So the whole 30 s is
  measured, and none of it is drawn as part of the chart.
- The clock is only measured from the phasing when the measurement is
  good to 25 ppm. Otherwise the phasing still lines the chart up, and the
  line length stays as it was.
- The clock error is kept (the median of the last 5, in
  `FAX_STATE_FILE`), so a chart without phasing, or the first one after a
  restart, starts with the right line length.
- Any chart whose clock wasn't measured from its own phasing is
  straightened when it ends: PiRO tries slants of up to 1.5 pixels a line
  and keeps the one that lines up its vertical edges best (frames, grids,
  coasts, the left edge of text), then shifts each line back. The chart
  then says "slant corrected". The slant found also counts as a clock
  measurement for later charts. Its left edge stays wherever the line
  happened to start, unless phasing lined it up.
- When a chart ends, noise damage is mended: a line spoilt across its
  width by a static crash (up to 3 in a row) is replaced by a blend of the
  lines either side, and patches of speckle much worse than the lines
  around them are smoothed. Clean drawing, text and grids are left alone.
  A deep fade that wipes out more lines can't be recovered. The chart
  then says how many lines were mended. `FAX_CLEANUP=off` turns this off.
- The stop signal (450 Hz) ends the chart. So do a new start signal,
  **Stop**, leaving Radiofax, transmitting, or 25 minutes.
- **Start now** begins a chart straight away, for a broadcast that is
  already under way. Its left edge is then wherever the line happens to
  start, and the clock correction is the last one measured.

Each chart is kept as a PNG (the last 6, for pages that open later; a page
that opens part-way through a chart is sent it so far). `FAX_SAVE_DIR`
also saves them to a folder. The receiver is PiRO's own JavaScript, run on
the server: 0.6% of a desktop CPU core (measured), so a few percent of a
Pi's. Not tested on an off-air signal yet.

### Configuration reference

All settings are environment variables. For the systemd service they go in
`/etc/piro/piro.env`. A line that is missing means the default shown.

| Variable | Default | What it does |
|---|---|---|
| `CIV_CONNECTION` | `usb` | `lan` controls an IC-7300MK2 over its own network interface instead of USB. It needs the `ICOM_LAN_*` settings and the radio's CI-V time-out turned on. See [LAN setup and safety](docs/icom-lan.md). |
| `CIV_SERIAL_PATH` | `/dev/ttyUSB0` | The radio's CI-V serial port. |
| `CIV_RADIO_MODEL` | none | Radio model, such as `IC-7300`. Picks the CI-V address. |
| `CIV_BAUD_RATE` | `19200` | Must equal the radio's "CI-V USB Baud Rate" menu setting. |
| `CIV_SCOPE_ENABLED` | off | `true` turns on the spectrum scope and waterfall. |
| `CIV_MAXIMIZE_USB_LEVELS` | on | At start-up, sets the radio's USB audio levels to maximum. `0` or `false` leaves them alone. |
| `WS_PORT` | `8080` | Port for the web app and its WebSocket. |
| `LOGIN_PROXY` | off | `on` makes a login mandatory, through a login proxy on this Pi such as oauth2-proxy: PiRO listens on 127.0.0.1 only and refuses any request without a signed-in user. See [Access from the internet with a login](#access-from-the-internet-with-a-login). Off: no login. |
| `WS_HOST` | all | The address the web app listens on. Unset: every address the Pi has, or 127.0.0.1 with `LOGIN_PROXY` on. With the login on, nothing else is allowed. |
| `IDLE_LOGOUT_MINUTES` | `60` with the login on | With `LOGIN_PROXY` on: after this many minutes (1 to 1440) with no taps, clicks or keys, a browser warns for a minute, then closes its connection and goes to `IDLE_LOGOUT_URL`. `off` or `0`: no idle logout. Ignored with the login off. |
| `IDLE_LOGOUT_URL` | `/oauth2/sign_out?rd=%2Flogged-out.html` | Where an idle logout goes: oauth2-proxy's sign-out, then PiRO's "Logged out" page. Must start with `/` or `http(s)://`. |
| `AUDIO_RX_DEVICE` | none | ALSA capture device, such as `plughw:CODEC,0`. Audio and all decoders are off without it. |
| `AUDIO_TX_DEVICE` | same as RX | ALSA playback device for transmit audio. |
| `AUDIO_SAMPLE_RATE` | `48000` | Audio sample rate. |
| `AUDIO_CHANNELS` | `1` | Number of audio channels. |
| `TX_AUDIO_ECHO` | on | In SSB, AM, FM and FreeDV, a browser's microphone audio while transmitting is also played in every other browser, so people sharing the radio hear each other. `off` turns it off. |
| `AUDIO_OPUS_BITRATE` | `24000` | Opus bit rate for compressed audio, in bits per second (6000 to 128000). See [Compressed audio for remote use](#compressed-audio-for-remote-use). `AUDIO_CODEC` is no longer used: each browser chooses. |
| `FT8_EARLY_DECODE_MS` | `2000` | Decode this many ms *before* the slot boundary (when the signal has ended) instead of at the boundary, so a guided reply is queued before the boundary and transmits in the very next slot rather than a parity cycle later. `0` decodes at the boundary (old behaviour). Lower it if late/slow-clock signals get clipped; raise it for more decode headroom. |
| `FT8_DECODE_TIMING` | off | `1` logs each decode's time, captured audio length, and early-vs-boundary to the journal, for tuning `FT8_EARLY_DECODE_MS`. |
| `FT8_TX_GRACE_MS` | `2000` | Start a transmission up to this many ms *after* the slot boundary (a small positive DT, which receivers tolerate) instead of waiting a full ~30 s parity cycle, whenever the reply is ready that late. Clamped per-send so the whole waveform still finishes before the next boundary. `0` only ever starts exactly on the boundary. |
| `SCREEN_TITLE` | `PiRO` | Title shown in the browser tab and on the page (a link to the source, see `SOURCE_CODE_URL`). |
| `JTTY_TX_FREQ_HZ` | `1450` | Audio frequency of JTTY's lowest tone, in Hz. The signal fills about 94 Hz above it. |
| `JTTY_RX_LOW_HZ`, `JTTY_RX_HIGH_HZ` | `200`, `2900` | Audio range, in Hz, searched for JTTY signals. The default is the whole range the decoder supports. Two extra fixed channels at 1350 and 1650 Hz (±150 Hz) are always searched as well. A narrower range saves a little CPU. |
| `JTTY_RX_QUALITY` | `economy` | JTTY decoder effort. `economy` uses about 40% of `full`'s CPU and decoded nearly as many weak signals in testing. `light` is in between, `full` matches WSJT-X's search exactly, and `auto` runs `full` but drops to `economy` when the Pi falls behind. |
| `OLIVIA_FREQ_HZ` | `1500` | Olivia's default audio centre frequency, in Hz, for sending and receiving, until it is changed in the UI. The signal is 250 Hz wide; the receiver searches 125 Hz either side. |
| `VARA_BW` | `500` | VARA bandwidth in Hz: `500`, `2300` or `2750`. See [VARA chat](#vara-chat). |
| `VARA_NAME`, `VARA_QTH` | none | Your name and QTH, sent to the other station after the opening report, as VarAC's profile (`<NAME:…>`, `<QTH:…>`). `STATION_GRID` goes with them as the locator. |
| `STT_WHISPER_SERVER`, `STT_MODEL` | none | whisper.cpp's `whisper-server` program and the Whisper model it loads, for the STT checkbox. PiRO starts it while STT is ticked. See [whisper.cpp](#whispercpp-stt-checkbox). |
| `STT_THREADS` | `4` | Threads `whisper-server` uses (1 to 16). |
| `STT_PORT` | `8178` | The local port `whisper-server` is started on (127.0.0.1 only). |
| `STT_MAX_SEGMENT_SEC` | `10` | A long over is sent in pieces this long (5 to 28 s), so its text appears as it goes. Longer: a little more accurate, but later. |
| `STT_ENGINE` | see text | `whisper` or `deepgram`. Without it: Deepgram if `DEEPGRAM_API_KEY` is set and whisper.cpp is not, otherwise whisper.cpp. |
| `DEEPGRAM_API_KEY` | none | A Deepgram API key: speech to text in the cloud instead of whisper.cpp. See [Deepgram](#deepgram-stt-in-the-cloud). |
| `DEEPGRAM_MODEL` | `nova-3` | The Deepgram model. |
| `DEEPGRAM_KEYTERMS` | phonetics, numbers, Q-codes | Words Deepgram listens out for, separated by commas (up to 100). Replaces the built-in list. |
| `DEEPGRAM_LANGUAGE` | `en` | The language Deepgram expects. |
| `DEEPGRAM_URL` | `https://api.deepgram.com` | Only for testing against another Deepgram-compatible server. Must start with `https://`, since the API key goes with every request; anything else is refused with a warning and the default used. |
| `STT_URL` | none | A `whisper-server` already running (on another computer, say), e.g. `http://192.168.1.20:8178`. Used instead of the two above. |
| `VARA_AUDIO_LATENCY_MS` | `500` | How far VARA's transmit audio lags what is written to the sound card, in ms (0 to 2000). The modem holds PTT that much longer and times its replies to suit. JS8 uses it too, to start its frames 0.5 s into the slot. |
| `OLIVIA_SQUELCH` | on | `off` turns off PiRO's filtering of junk characters and decodes exactly as fldigi does with its squelch off. See [Olivia](#rtty-jtty-olivia-and-feld-hell). |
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
| `WSPR_UNATTENDED` | off | `on` makes WSPR receive by itself 10 minutes after the last browser leaves: the radio goes to the WSPR frequency of its band (USB, DATA on), and goes back to how it was when a browser connects. It never transmits then. See [WSPR](#wspr). |
| `WSPR_BAND_CYCLE` | on | While WSPR receives unattended, it moves to the next band every `WSPR_BAND_MINUTES`, 160 m up to 6 m and round again, and starts the antenna tuner after each change. `off` stays on the one band. |
| `WSPR_BAND_MINUTES` | `6` | Minutes on each band in the unattended band cycle. WSPR slots are 2 minutes, so it is rounded to an even number; 2 changes band every slot. |
| `WSPR_SKIP_BANDS` | none | Bands left out of the unattended band cycle, separated by commas: for example `160m,6m` (or `160,6`). The bands are 160m 80m 40m 30m 20m 17m 15m 12m 10m 6m. If the radio is on a skipped band, the cycle starts on the next one. |
| `TLS_CERT_PATH`, `TLS_KEY_PATH` | none | Set both to serve HTTPS and WSS. Needed for the microphone from other devices. |
| `ALLOWED_ORIGINS` | none | Extra web origins allowed to open the WebSocket, separated by commas, such as `https://radio.example.net`. Normally not needed: PiRO's own page is always allowed. Set it only behind a reverse proxy that changes the `Host` header. `*` allows any origin (not recommended). |
| `CIV_SILENT_RESTART_MINUTES` | off | If the radio hasn't answered CI-V for this many minutes (1 to 1440), PiRO exits so systemd restarts it and reopens the serial port. Helps only if the USB serial link wedged; a radio whose CI-V hung needs switching off and on. With the radio switched off, PiRO would restart every N minutes. |
| `RIGCTL_PORT` | none | Turns on the port for other programs, on this TCP port (Hamlib's usual one is `4532`). See [Other programs: the rigctl port](#other-programs-the-rigctl-port). |
| `RIGCTL_HOST` | `127.0.0.1` | Who can connect to it: `127.0.0.1` is programs on the Pi only; `0.0.0.0` is other computers too. |
| `RIGCTL_PTT` | off | `true` lets those programs key the radio. Without it they can't; unkeying always works. |
| `ICOM_SERVER_PORT` | none | Turns on the Icom LAN server: its control port (Icom's usual one is `50001`); CI-V and audio use the next two. See [Other programs: the Icom LAN server](#other-programs-the-icom-lan-server). |
| `ICOM_SERVER_USERNAME`, `ICOM_SERVER_PASSWORD` | none | The login programs must give. Both are needed: 1 to 16 printable characters each. |
| `ICOM_SERVER_HOST` | `0.0.0.0` | The address it listens on: all of the Pi's addresses, or one of them. |
| `ICOM_SERVER_RADIO_NAME` | the radio model | The radio's name as programs show it. |
| `CW_KEY_LINE` | none | USB only; ignored with `CIV_CONNECTION=lan`. `dtr` or `rts`: the CW paddle keys the radio with that line of the USB serial port. Set the radio's USB Keying (CW) to the same line. Unset or `off`: the paddle keys with CI-V PTT. See [CW](#cw). |
| `CW_PADDLE_DELAY_MS` | `250` | How long the server holds paddle elements before sending them, so they go out with even timing (50 to 1000). Lower at home, higher on a poor link. |
| `SOURCE_CODE_URL` | PiRO's repository | Where the page's title links: the source of the PiRO you run. Leave it unset for an unchanged copy; if you have changed PiRO, point it at your own source (see [Licence](#licence)). |
| `STATIC_DIR` | `src/client` | Folder the web app is served from. |
| `RNNOISE_BIN` | `rnnoise_demo` | Path to the patched `rnnoise_demo`. |
| `RNNOISE_WET` | `0.25,0.5,0.75,1.0` | Blend ratio for each level of the "RNN" button. |
| `HAMNOISE_QUALITY` | `classic` | `classic` or `v2`. See [HamNoise](#hamnoise-hamnoise-button). |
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

### Updating

```bash
cd ~/PiRO
git pull
npm install
sudo systemctl restart piro
```

The web app caches itself in the browser through a service worker. That cache
is renamed (the version number in `src/client/sw.js`) whenever the client
files change, so a normal refresh picks up an update. If you edit the client
files yourself, bump that version number too. If a page still looks old, do
one hard refresh (Ctrl+Shift+R, or Cmd+Shift+R on a Mac).

### Troubleshooting

- **Permission denied on the serial port.** Running by hand: add yourself to
  `dialout`, then log out and in. Under systemd the unit adds the group, so
  check `CIV_SERIAL_PATH` instead.
- **`npm install` fails with `node-gyp` or compiler errors.** Install
  `build-essential` and `python3`, and check that Node is version 20 or newer.
- **A program can't connect to the Icom LAN server.** Check the log for
  "Icom LAN server on ...". "wrong username or password" means just that;
  after five, that address is ignored for a minute. "refused: ... has the
  radio" means another program has it. "receive audio codec ... is not
  offered" means the program asked for an audio format PiRO doesn't have
  (in wfview, choose PCM or uLaw, not Opus). A firewall must let the three
  UDP ports through.
- **The page says "The radio isn't answering".** Several CI-V requests in a
  row timed out and none has been answered for 30 seconds. Check that the
  radio is on. If it is, and the USB audio still works, the radio's CI-V
  has probably hung: RF getting into the USB lead while transmitting can
  do this, more so at high power. Switch the radio off and on; PiRO keeps
  trying, and the banner goes when the radio answers. Clip-on ferrites on
  the USB lead, at both ends, help stop it happening. Until the radio
  answers, PiRO may also refuse changes after CW ("Can't change that while
  transmitting."): it can't confirm the radio stopped sending. To have
  PiRO restart itself after a few minutes of this (which helps only if the
  USB serial link itself wedged), set `CIV_SILENT_RESTART_MINUTES`.
- **The page says "Paused".** A program on the Icom LAN server has the
  radio. PiRO carries on when it disconnects, or 15 seconds after it stops
  answering.
- **A program can't use the rigctl port.** Check the log for "Hamlib-style
  control port (rigctl) on ...". If the program is on another computer, set
  `RIGCTL_HOST=0.0.0.0`. `RPRT -11` for PTT means `RIGCTL_PTT` isn't on;
  `RPRT -9` means the change was refused because the radio is transmitting,
  or (data PTT) the radio isn't in DATA mode.
- **Every CI-V command times out.** The baud rate must match the radio's menu
  setting exactly, CI-V Transceive must be on, and nothing else (another CAT
  program, or a second PiRO) may hold the port. "CI-V queue full" errors
  mean the same thing: the radio isn't answering, so PiRO stops taking
  new requests rather than letting them pile up.
- **"Dropped a late OK (or NG) from the radio" in the log.** A request timed
  out and the radio answered afterwards. PiRO ignores that answer so it
  can't be taken for the answer to the next request. Now and then is
  harmless; often means the CI-V link is slow or overloaded (check the
  baud rate, and try with the scope off).
- **"PTT release not confirmed: the radio may still be transmitting."** The
  radio rejected, or didn't answer, PTT off several times. Look at the
  radio: if it is transmitting, unkey it on the front panel. Then press Stop
  or release PTT in PiRO; once the radio confirms, PiRO puts back the
  settings it changed. Check the CI-V cable and baud rate if it happens again.
- **"Can't change that while transmitting."** A setting was changed while the
  radio was on the air. Stop, or release PTT, and try again.
- **The CW paddle plays a sidetone but the radio doesn't transmit.** With
  `CW_KEY_LINE`, the radio's USB Keying (CW) must be set to the same line
  (DTR or RTS), and the radio must be in CW. PiRO turns semi break-in on
  while keying; check the log for "could not check or set break-in".
  Without `CW_KEY_LINE`, try setting it: keying with CI-V PTT in CW mode
  has not been checked on a real radio.
- **Audio drops out briefly every few seconds in CW mode only.** Before
  v134 the CW3 decoder held up the whole server for half a second or more
  every 8 seconds (longer on a Pi), so no audio went out meanwhile. Update
  to v134 or later. If you can't, choose CW 1 or CW 2 with the CW button.
- **Audio on a phone has gaps, and the log says "a browser is falling
  behind".** That browser's connection couldn't keep up, so the server
  skipped some of its audio and scope frames instead of letting them pile
  up (see [Compressed audio for remote use](#compressed-audio-for-remote-use)).
  "caught up after ... s" says how long it lasted. Switch that browser to
  Opus or ADPCM with the Audio button, or turn the scope off on it.
- **The page loads but never connects, and the log says "refused a
  connection from origin".** PiRO only accepts its WebSocket from its own
  page. Behind a reverse proxy that changes the `Host` header, add the
  address in the browser's address bar to `ALLOWED_ORIGINS`, such as
  `ALLOWED_ORIGINS=https://radio.example.net`.
- **After an idle logout, the sign-in page shows instead of "Logged
  out".** The login proxy needs `/logged-out.html` without a login: add
  `skip_auth_routes = ["GET=^/logged-out\\.html$"]` to oauth2-proxy's config.
- **With `LOGIN_PROXY` on, the page says "Login required".** PiRO didn't
  get a signed-in user. The proxy must be on the same Pi, point at
  `http://127.0.0.1:` and PiRO's `WS_PORT` (8080 unless set), and pass
  the user on (oauth2-proxy's `pass_user_headers`, on by default). The log
  says why each request was refused.
- **With `LOGIN_PROXY` on, PiRO won't start: "Login settings: ...".**
  `WS_HOST` or `RIGCTL_HOST` would let people in without the login. Use
  127.0.0.1, or leave them unset.
- **The service restarts over and over.** Look at `journalctl -u piro`. "The
  serial port ... closed unexpectedly" or an error opening the port means
  the radio is off or its USB is unplugged: PiRO keeps trying until it is
  back.
- **No audio devices.** Install `alsa-utils` and check `arecord -l` shows the
  radio's codec. Some radios use a second USB cable for audio.
- **A noise-reduction button does nothing.** Look at `journalctl -u piro`. For
  "RNN", `rnnoise_demo` is probably not on the `PATH`, or is the unpatched
  build. Re-do the check in [RNNoise](#rnnoise-rnn-button).
- **The server runs at 100% CPU after turning HamNoise on.** Make sure
  `HAMNOISE_QUALITY` is not set to `v2` on a Raspberry Pi.
- **Voice transmits, but the other station hears the radio's own
  microphone (or nothing), not the browser's.** On the radio, Menu > Set >
  Connectors > MOD Input > **DATA OFF MOD** must be **MIC,USB** or
  **USB**. See [the radio settings](#radio-settings).
- **A digital transmission (FT8, RTTY, JTTY, Olivia, JS8, VARA, Feld-Hell, SSTV) keys
  the radio but shows no power.** The radio's display should read USB-D or
  LSB-D while it transmits; PiRO turns DATA mode on with CI-V `1A 06`
  (before v78 it sent the wrong command, so DATA mode never came on). Then
  check on the radio: Menu > Set > Connectors > MOD Input > **DATA MOD**
  must be **USB**, and USB MOD Level not 0 (see
  [the radio settings](#radio-settings)). If it only happens sometimes,
  update to v80 or later: PTT used to follow the DATA mode command so
  closely that the radio could transmit from the microphone instead. PiRO
  now confirms DATA mode, and waits for it to take, before keying. A
  warning saying DATA mode was turned off during a transmission means
  something changed the radio's mode while it was sending.
- **FT8 or WSPR decodes nothing or at the wrong times.** Check the system
  clock with `timedatectl`. It must show "System clock synchronized: yes".
- **"Local area" in Current conditions is all N/A.** A red line at the top
  of the window says why, if PiRO knows: no grid set, or wspr.live couldn't
  be reached or refused the query (the Pi needs internet access to
  `db1.wspr.live`, HTTPS). The server log (`journalctl -u piro`) has a
  "Band conditions:" line for every fetch. To test from the Pi itself, run
  `node test/manual-wspr-live.js QF22` (your grid): it sends the same
  queries and prints what comes back. With no red line, no WSPR reporters
  near you were heard in the last hour. Before v92, `ETIMEDOUT` within half
  a second was Node giving up too soon on a far server (see below).
- **`ETIMEDOUT` after a fraction of a second** when reaching a server
  abroad. Node gives each address only 250 ms to connect, and wspr.live (in
  Europe) is about 300 ms from Australia. Since v92 PiRO allows 5 s.
- **WSPR spots don't reach wsprnet.org.** The WSPR panel says whether the
  last upload worked. Uploading needs `STATION_CALLSIGN`, `WSPR_GRID` (or
  `STATION_GRID`) and internet access from the Pi (to `wsprnet.org`, port
  443, or 80 if it falls back to HTTP: the log says which), and must not be
  turned off with `WSPR_UPLOAD=off`.
- **The WSPR Transmit box can't be ticked.** Its tooltip says why: usually
  `STATION_CALLSIGN` or the grid is not set, or the callsign has a `/`.
- **The microphone is blocked in the browser.** Use HTTPS (see
  [Installing PiRO](#installing-piro)).
- **The Squelch button says Paused.** It only works in SSB, AM and FM
  voice. In CW, with DATA mode on, or in FT8, FreeDV and the other digital
  modes it stands aside and lets all the audio through.
- **The squelch stays shut on a station I can hear.** It needs to hear
  the pitch of a voice, and very weak or badly distorted signals may not
  show one. Switch it off for weak stations.
- **Audio breaks up away from home.** Check the Audio button says Opus or
  ADPCM, not "full"; tap it if not. Full audio needs about 770 kbit/s each
  way. Compressed audio plays 0.2 s behind, to ride out a slow network;
  if it still breaks up, the connection is losing packets. A browser that
  can't decode Opus (Firefox on Android, Safari before 26) uses ADPCM,
  which needs 48 kbit/s each way.
- **The Audio button can't be tapped.** The server can't compress audio:
  `AUDIO_CHANNELS` must be 1.

- **The STT panel says it "didn't start".** The line after it is
  whisper.cpp's own message. Check `STT_WHISPER_SERVER` and `STT_MODEL`
  are full paths that exist, and try the command by hand:
  `whisper-server -m <model> --port 8178`. With `STT_URL`, check the other
  computer's server answers at that address.
- **The STT checkbox is missing.** It shows only in voice modes: SSB, AM
  and FM with DATA mode off and no app mode (FT8, JS8 and so on), and
  FreeDV.
- **STT says "paused".** It pauses while you transmit.
- **STT shows no text.** The status line shows the last over: how long it
  was, and how long it took to transcribe ("6.2 s to transcribe"), or
  "nothing kept". The journal has a line for every over with what was
  heard and what was dropped and why: `journalctl -u piro -f | grep STT`.
  If transcribing takes longer than the overs, whisper.cpp falls behind
  and only the latest two waiting overs are kept: use a smaller model, a
  faster computer (`STT_URL`), or Deepgram. With Deepgram, a time of more
  than a second or two means a slow internet connection.
- **STT shows text that wasn't said.** Whisper makes things up on noise.
  Use it on signals you can mostly hear, and check by ear.
- **STT with Deepgram says "Transcription failed: Deepgram: HTTP 401".**
  The key is wrong or was deleted: check `DEEPGRAM_API_KEY` in
  `/etc/piro/piro.env` (no spaces or quotes around it). HTTP 402 means the
  account has no credit left. "connecting to Deepgram…" that ends in an
  error means the Pi can't reach `api.deepgram.com`: check its internet
  connection.
- **JS8 decodes nothing.** Check that signals show on the audio spectrum,
  and that the Pi's clock is right: JS8 needs it within a
  second or so of UTC (`timedatectl` should say "System clock synchronized:
  yes"). If others decode you late or not at all, try
  `VARA_AUDIO_LATENCY_MS` at 300 or 800.
- **The JS8 panel says "not running on the server".** Audio isn't set up
  (`AUDIO_RX_DEVICE`), or PiRO was updated without a restart.
- **VARA calls never connect, or links drop.** Both stations must use the
  same bandwidth (`VARA_BW`). Watch the status line: if the other station
  is heard (its CQ is listed, or "someone is calling…" shows) but the link
  fails, the timing may be off. Try `VARA_AUDIO_LATENCY_MS` at 300 or 800.
  Check the transmit audio level the same way as for the other digital
  modes: no ALC.
- **The VARA panel says "not running on the server".** The server has no
  VARA: either audio isn't set up (`AUDIO_RX_DEVICE`), or PiRO was updated
  but not restarted, so the old server is serving the new page (the build
  number beside the title is the server's). Restart it:
  `sudo systemctl restart piro`.
- **The VARA panel says why it can't run.** It needs `STATION_CALLSIGN` and
  a sample rate of 48000.
- **EasyPal shows the mode and S/N but no picture.** A plain (not
  Reed-Solomon) file needs every segment: one lost segment and it never
  completes. Ask the sender to use an `.rs` setting, or to send again. A file
  already received is not shown a second time. Below about 10 dB S/N
  (16-QAM) or 15 dB (64-QAM) segments are lost; mode B or E with 4- or
  16-QAM copes with weaker signals.
- **EasyPal sends a small or blurry picture.** The picture is made to fit
  `EASYPAL_TX_SECONDS`. In 90 s (mode B, 16-QAM, RS2) that is a JPEG of
  about 15 kB, so a photo goes out at about 430 to 550 pixels across. Allow
  120 or 180 s for a bigger picture, or turn `EASYPAL_TX_RS` down.
- **EasyPal won't send: "Put the radio on USB first".** EasyPal is sent on
  USB with DATA MODE. Pressing the EasyPal button sets USB.

### Hardware diagnostics

The `test/manual-*.js` scripts talk to a real radio. Stop the service first,
because they need the serial port. None of them transmits.

If you key CW with the USB cable (`CW_KEY_LINE`), the scripts drop that
line too, as PiRO does: opening the port raises it, which would key the
radio in CW with break-in on. They take `CW_KEY_LINE` from the shell, or
else from `/etc/piro/piro.env`, and print which (for example "CW key line:
DTR (from /etc/piro/piro.env)"). Other programs that open the radio's
serial port (a terminal program, Hamlib, a logger on a PC) don't know to:
leave break-in off when you're not sending CW.

```bash
node test/manual-civ-test.js /dev/ttyUSB0            # basic CI-V check (optionally add the address: 0x94)
node test/manual-scope-test.js /dev/ttyUSB0          # does your radio deliver scope data? (may need CIV_BAUD_RATE=115200)
node test/manual-scope-span-diagnostics.js /dev/ttyUSB0   # scope span slider rejected ("Radio rejected request")
node test/manual-smeter-diagnostics.js /dev/ttyUSB0       # S-meter shows wrong values; prints the raw reply bytes
node test/manual-txpower-diagnostics.js /dev/ttyUSB0      # TX power setting rejected (NG)
node test/manual-ws-test.js ws://<pi-hostname-or-ip>:8080 # talk to a running server's WebSocket
node test/manual-wspr-live.js QF22                        # Current conditions "Local area": the wspr.live queries from this machine (no radio needed)
```

If you open an issue about one of these, include the script's full output and
what the radio's front panel showed. `docs/civ-notes.md` explains the common
causes.

---

## Part 2: For developers

1. [Architecture](#architecture)
2. [Design rules](#design-rules)
3. [Project layout](#project-layout)
4. [Components in detail](#components-in-detail)
5. [WebSocket protocol](#websocket-protocol)
6. [Testing](#testing)
7. [Making a change](#making-a-change)
8. [Ported code](#ported-code)

### Architecture

PiRO is one Node.js process on the Pi, and a web app (a PWA) in the
browser. There is no build step: the browser loads plain ES modules.

```
  Browsers (phones, PCs)                   Raspberry Pi
 +------------------------+  WebSocket  +-----------------------------------+
 | app.js (the whole UI)  |<----------->| ControlServer (ws-server.js)      |
 | RigLink (rpc.js)       | JSON control|   requests -> events -> bridges   |
 | AudioPipeline, scope   | and tagged  |   state snapshot, broadcasts      |
 +------------------------+ binary      |   PTT watchdog (10 min)           |
                            frames      |                                   |
                                        | CivDriver ----- CI-V serial --+   |
                                        | AudioBridge --- ALSA ---------+   |
                                        | feature bridges -> workers    |   |
                                        +-------------------------------|---+
                                                         one USB cable  v
                                                              Icom transceiver
```

- **CivDriver** (`src/civ/driver.js`) owns the serial port. It sends one
  CI-V request at a time, matches replies, and emits the radio's own
  changes (frequency, mode, scope lines).
- **ControlServer** (`src/server/ws-server.js`) serves the web app and the
  WebSocket. It answers requests, keeps the shared state that a new
  browser gets on connect, broadcasts changes, and runs the PTT watchdog.
  Requests for a feature become internal events that its bridge handles.
- **AudioBridge** (`src/server/audio-bridge.js`) runs `arecord` and
  `aplay` on the radio's USB codec. It sends received audio to the
  browsers (raw PCM, Opus or ADPCM, per browser) and plays microphone
  audio to the radio.
- **Feature bridges** (`src/server/*-bridge.js`, plus
  `src/audio/ft8-bridge.js` and `src/audio/tty-bridge.js`): one per
  feature. Each listens to ControlServer's events, reads received audio
  or writes transmit audio, drives the radio through CivDriver, and
  broadcasts results.
- **Workers.** Heavy decoding and encoding (FT8, JTTY, Olivia, JS8, SSTV, WSPR,
  EasyPal) and the VARA modem run in worker threads, so the main thread stays free for CI-V,
  audio and the WebSocket.
- **Separate programs and services.** FreeDV RADE (`rade_c`), RNNoise
  (`rnnoise_demo`) and speech to text (whisper.cpp's `whisper-server`) run
  as their own processes, started by their bridges. Speech to text can use
  Deepgram's cloud service over HTTPS instead. If one fails, PiRO reports
  it and carries on.
- **The client** (`src/client/`): `app.js` is the whole UI. `rpc.js`
  (RigLink) wraps the WebSocket and re-dispatches every server event as a
  DOM event. `audio.js` plays and records with Web Audio. `scope.js` draws
  the spectrum and waterfall. `sw.js` caches the app for offline start;
  page loads go to the network first, so a login proxy can redirect them.

[`docs/architecture.drawio`](docs/architecture.drawio) is a UML diagram of
the main classes and how they connect: browser client, server, feature
bridges, CI-V, the IC-7300MK2 LAN driver, audio, the Icom LAN server and
the rigctl port, and the programs and services outside PiRO. Its
second page lists which events each server
part listens to and sends. Open it in [draw.io](https://app.diagrams.net/)
or the draw.io desktop app. [`docs/architecture.png`](docs/architecture.png)
is a preview of the first page.

[![PiRO class diagram](docs/architecture.png)](docs/architecture.png)

### Design rules

- **The radio is the source of truth** for its settings: frequency, mode,
  filter, DATA mode, power, preamp, NR and the rest, including changes made
  on its front panel. **The server is the source of truth** for its own
  settings: the app-level modes (FT8/FT4, FreeDV, JTTY, Olivia, JS8, VARA,
  Feld-Hell, SSTV, EasyPal, Radiofax, WSPR) and their frequencies, the decoder
  options, the notes. Every browser shows what the radio or the server
  reports, by event or by polling. A browser never treats its own copy as
  the truth.
- Server settings live in `ControlServer.state` (the connect snapshot) and
  are broadcast when they change. The browser that made a change does not
  send radio commands again when it hears the broadcast.
- Phones disconnect and reconnect often. Transmissions and receivers stop
  when the last browser leaves.
- A feature that changes a radio setting (mode, DATA mode, power, key
  speed, break-in, NR, filter) puts it back afterwards, also on Stop and on
  errors.
- Before keying audio, DATA mode is confirmed with `ensureDataMode()`
  (`src/civ/data-mode-guard.js`): read back, retried, then a settle time.
  PTT straight after the command could transmit from the microphone.
- Anything that transmits without PTT has its own time limit, because the
  PTT watchdog doesn't see it.
- CAT control is on the server (Node `serialport`), not the browser's Web
  Serial API. So any browser works, including Safari and iOS, and the
  browser needn't be near the radio.
- Audio uses the radio's own USB codec through ALSA: no extra sound card
  or virtual audio cable.
- There is no login unless `LOGIN_PROXY` is on. Then it is mandatory:
  every way in needs it (`src/server/login-proxy.js`), and a setting that
  would leave a way round it stops PiRO at startup. A new listening port
  must stay on loopback with the login on, or have its own login. Without
  the login, remote use is expected over a VPN. PiRO compresses audio for
  such links.

`docs/civ-notes.md` has the CI-V command history and corrections, and is
worth reading before changing anything in `src/civ/`.

### Project layout

```
src/
  civ/        CI-V: framing and BCD (frame.js), commands (commands.js),
              the driver (driver.js), scope line reassembly (scope.js),
              the DATA mode guard (data-mode-guard.js)
  server/     index.js (env vars, wiring), ws-server.js (ControlServer),
              protocol.js (every request and event, documented inline),
              static-server.js, audio-bridge.js and audio-codecs.js,
              scope-bridge.js, one *-bridge.js per feature,
              radio-setup.js (NR, notch and filter for fax and EasyPal),
              band-conditions.js, wsprnet.js, freedv-reporter.js, png.js,
              varac.js (VarAC's messages and CQ slots),
              stt-text.js (what is kept of Whisper's or Deepgram's text,
              callsigns)
  audio/      ALSA (alsa.js, mixer.js), Opus (opus-codec.js), PCM framing,
              resampling (resample.js, decimator.js), FFT (fft.js),
              noise reduction (rnnoise-filter.js, hamnoise-filter.js),
              voice-squelch.js, and the modems:
                CW       cw-decoder.js, hamfist-cw-decoder.js, deepcw-decoder.js
                RTTY     rtty-decoder.js, rtty-encoder.js
                FT8/FT4  ft8-bridge.js, ft8-decode-worker.js, slot-clock.js,
                         psk-reporter.js (codec: @e04/ft8ts)
                JTTY     jtty-codec.js, jtty-tx.js, jtty-rx.js,
                         jtty-tbcc-decode.js, jtty-decode-worker.js
                Olivia   olivia-dsp.js, olivia-tx.js, olivia-rx.js,
                         olivia-decode-worker.js
                JS8      js8/ (js8-fft.js, js8-codec.js, js8-decoder.js,
                         js8-modulator.js, js8-jsc.js and its word list
                         jsc-words.txt.br, js8-varicode.js), js8-worker.js
                Hell     hell-font.js, hell-tx.js, hell-rx.js, hell-ocr.js
                SSTV     sstv-modes.js, sstv-rx.js, sstv-tx.js,
                         sstv-decode-worker.js, sstv-encode-worker.js
                WSPR     wspr-codec.js, wspr-rx.js, wspr-decode-worker.js
                Fax      fax-rx.js (fax-tx.js makes test signals)
                EasyPal  drm/ (HamDRM receiver and transmitter),
                         easypal-decode-worker.js, easypal-encode-worker.js
                FreeDV   rade-pipeline.js (runs the rade_c programs)
                VARA     xara/xara.wasm (Xara's VARA HF modem in
                         WebAssembly), xara/xara.js, vara-worker.js
              tty-bridge.js sends RTTY, JTTY, Olivia and Feld-Hell.
  client/     the PWA: index.html, styles.css, app.js (the whole UI),
              rpc.js (RigLink), login-check.js, idle-logout.js,
              logged-out.html, audio.js, mic-capture-processor.js,
              audio-codec.js (shared with the server), scope.js, smeter.js,
              vswr.js, ft8-qso.js, sw.js, manifest and icons
test/         *.test.js and *.test.mjs (npm test), manual-*.js (see Testing)
  fixtures/   recordings and pictures the tests use
docs/
  civ-notes.md        CI-V command history and corrections, scope byte
                      layout, DATA mode, the PTT watchdog
  ui-notes.md         one section per build: what changed, bugs and causes
  audio-notes.md      the audio pipeline (PCM and Opus, levels)
  pwa-notes.md        HTTPS, certificates, installing to a home screen
  install-debian.md   the install steps with more explanation
  login-wordpress.md  members' login through a WordPress site (OpenID
                      Connect Server plugin, oauth2-proxy, Caddy)
  architecture.drawio UML class diagram and event-wiring table (draw.io)
  architecture.png    preview of the class diagram
deploy/       piro.service (systemd unit), piro.env.example,
              oauth2-proxy.cfg.example and wordpress/piro-login.php
              (members' login; see docs/login-wordpress.md)
models/       bundled DeepCW and HamNoise models, with their licences
third_party/  notes, licences and test harnesses for the ported code;
              xara/ also builds xara.wasm (build-wasm.sh)
```

### Components in detail

#### Scope

The waterfall uses Google's "Turbo" colour map (see `docs/ui-notes.md`).

**The scope stays centered on the current frequency, with 50kHz division
markers below it and a "Scope Span" slider (2.5/5/10/25/50/100/250/500
kHz, default 100kHz) to control the width to each side of center** (a
"100kHz" span tuned to 7100kHz displays 7.000-7.200MHz — confirmed on
real hardware; see `docs/ui-notes.md`/`docs/civ-notes.md`). Mode is set
to Center once
when scope output is enabled (`ScopeBridge#start()`) — Center mode's
displayed center automatically tracks the VFO on the radio itself, so
this one-time setup keeps it centered through band clicks, direct entry,
scope click-to-tune, and even the front panel, with no per-change command
needed. Span is **not** set at server startup at all — the client
requests the default itself once connected, and the same slider changes
it on demand via the `setScopeSpan` WebSocket request; the slider's own
value is an index into the eight span options (equal positions along its
range), and every one of their values maps exactly onto one of the
radio's 8 fixed presets, no clamping needed. The 50kHz gridlines/tick
labels are computed by
`scopeDivisions()` and drawn/rendered fresh on every scope line — see
`docs/ui-notes.md`.

Getting the span command right took real back-and-forth, worth tracking
honestly since it took a genuine upgrade in source quality to finally
resolve. Several wire-format guesses were tried and confirmed wrong by
real hardware testing — including one that had checked out byte-for-byte
against a concrete worked example from an informal online source, which
still turned out wrong: it claimed the value was a single-byte *index*
(0-7) and that presets were labeled by their **half**-width, both
incorrect. The breakthrough was Icom's own official IC-7300 CI-V
reference manual (Section 19), whose own reference table explicitly
confirms the value is the span **directly in Hz** — settling a question
no prior source had actually answered unambiguously. The manual also
revealed a second, separate bug: scope mode-setting needed a 2-byte
payload, not the 1-byte one this project had been sending (which hadn't
been causing visible failures, just not matching spec). The exact byte
*position* of the span value within its 6-byte payload still isn't
independently hardware-confirmed the way frequency encoding is — PDF
extraction of the manual's own diagram is inherently lossy — so
`test/manual-scope-span-diagnostics.js` has been updated with the
manual-derived encoding as its primary candidate for final verification
against real hardware. See `docs/civ-notes.md` for the full history and
`docs/ui-notes.md` for the span slider.

**S-meter**: bucketed into 16 segments (S0 through S9 individually,
+10dB through +60dB over S9) using real calibration data — refined
twice now as better data became available: first an even-spacing
placeholder (no manufacturer table existed at the time; Icom's S-meter
is well-documented as non-linear/inconsistent across models/firmware),
then a supplied raw-value-range table that could only distinguish
"S1-S3" as one combined bucket, and now a power-curve-derived table
giving individual S1-S9 buckets, superseding that combined range
entirely. Just the bucketed label is shown (e.g. "S7") — an earlier
version also showed the raw value alongside it, dropped per explicit
request (see `docs/ui-notes.md`).

**VSWR while transmitting**: the same S-meter bar switches to showing
VSWR (green ≤1.5, orange >1.5–3, red >3, capped at 5) whenever PTT is
active, reverting back once released. `CivDriver#getSWR()` reuses the
S-meter's now-hardware-confirmed byte decode, since it lives under the
same CI-V command group and Icom's manual documents it in the identical
table style — a reasoned extension backed by clean matches against all
of the manual's own documented examples, but **not independently
confirmed against a real transmit into a known load** the way S-meter
itself now is. See `docs/civ-notes.md` for the full reasoning and
`src/client/vswr.js`/`test/vswr.test.mjs` for the raw-to-VSWR conversion.

**Receive filter (Filter 1/2/3)**: no standalone CI-V command exists for
this — it's the second byte of the existing mode-set command, so
`CivDriver#setFilter()` reads the current mode first and resends it
unchanged alongside the new filter byte, rather than risking an
accidental mode change.

**Transmit power (100/75/50/25/5W dropdown)**: `CivDriver#setTxPower()`
converts watts to the CI-V level's raw 0-255 range via a **simple linear
assumption** (100W rated max) — that part remains unverified. The byte
*encoding* itself, however, was tested on real hardware and found
wrong: the first attempt (standard BCD) got every write rejected
outright (NG), root-caused to an invalid byte value for higher
wattages, and fixed by reusing the packing already confirmed for the
S-meter. See `docs/civ-notes.md` for the full story, and
`test/manual-txpower-diagnostics.js` if it's still rejected on your
hardware (safe to run — it never engages PTT or transmits anything).

**RX gain (vertical slider, right of the scope)**: raw 0-255, no unit
conversion, defaulting to 255 (max). Applies the TX power lesson
immediately rather than repeating it — RF gain lives in the same CI-V
command group as TX power, so `CivDriver#setRxGain()` uses the same
byte packing from the start. Worth being precise about what that rests
on: it's an inference on top of an inference (TX power's fix for its own
NG rejection hasn't itself been hardware-confirmed yet), not something
independently verified for RX gain specifically. See `docs/civ-notes.md`.

**CW iambic paddle**: replaces the PTT button with Dot/Dash buttons
whenever the mode is CW. Real limitation worth stating plainly: there's
no CI-V primitive for timed keying, so every element goes through the
same PTT toggle used for voice, over the full WebSocket + serial round
trip — expect visibly less precise timing than a hardware keyer,
especially at higher WPM. Defaults to a conservative 15 WPM given that
latency. See `docs/ui-notes.md` for the full design, including a
defense-in-depth session timer that closes a real gap in the PTT
watchdog below (a stuck paddle producing continuous keying wouldn't
otherwise trip it, since each element's brief gap resets the server-side
timer).

**PTT fail-safe (10-minute automatic cutoff)**: enforced server-side,
required for this style of remote operation under the Australian
amateur class licence (`Radiocommunications (Amateur Stations) Class
Licence 2023`, s.13(4)(b)). Deliberately not client-side — the server is
the persistent process, so a crashed browser tab or dropped network
connection while transmitting still gets caught, which is exactly the
scenario the rule exists to guard against. Normal CW keying never trips
it, since every PTT-off (including the natural gaps between keyed
elements) resets the timer — only a truly continuous, unbroken
transmission accumulates toward the limit. See `docs/civ-notes.md` for
the full design and the one known gap (not persisted across a server
restart) that's accepted rather than solved.

#### CW decoders

**CW decoder**: activates automatically whenever mode is CW, decoding
from the radio's own RX audio server-side (a hard dependency on
`AUDIO_RX_DEVICE` being configured — see below) and streaming text to a
scrolling ticker under the S-meter. Built and tuned against synthetic
generated audio, not assumed correct — four real bugs (a cold-start
silent-drop bug, a wrong-direction speed-adaptation bug, a genuine
noise-vs-speed-range tuning tradeoff, and a bug where any message
starting with a dash — including "CQ", the most common CW call there is
— had its very first character misread) were found and fixed this way;
see `docs/civ-notes.md` for the full account. Clicking to tune the scope
while in CW mode also sets the exact clicked frequency rather than
snapping to the nearest kHz, the same as RTTY mode, since a CW signal's
own bandwidth is too narrow for kHz-precision tuning to reliably land on
it. Worth being direct about realistic expectations: like any CW
decoder, weak or noisy signals degrade it, sometimes significantly —
this is a genuinely useful aid for clean-to-moderate signals, not a
guarantee of accurate copy in poor conditions, the same caveat that
applies to dedicated hardware/software CW decoders generally. The app
uses "CW3", the DeepCW decoder, and the mode chip just reads "CW". Two
other decoders are kept but hidden for now (since v84): to offer them
again, set `CW_DECODERS_IN_UI` in `src/client/app.js` to
`['CW1', 'CW2', 'CW3']`; the chip then reads "CW 1"/"CW 2"/"CW 3" and a
click while already in CW cycles CW1 -> CW2 -> CW3 -> CW1. "CW1" is the original decoder
described above, "CW2" is a from-scratch port of Jonathan Dawson's
"Hamfist" decoder (https://github.com/dawsonjon/HamFist): an FFT-based
design that decodes across several frequency channels at once (no pitch
calibration needed — whichever channel has the tone lights up on its
own), with histogram-based (rather than fixed-ratio) dot/dash/gap
classification and a Bayesian beam-search decode backed by a ~9800-word
autocorrect dictionary; and "CW3" is a neural-network decoder ported from
`e04/deepcw-engine` (https://github.com/e04/web-deep-cw-decoder): a small
CNN+CTC model run via `onnxruntime-node`, with no timing/classification
model at all. Unlike CW1/CW2, CW3 doesn't decode live character-by-
character — it batches 5-20 second audio windows through the model, so
its output arrives in bursts every several seconds rather than as each
element is keyed. It also depends on a native `onnxruntime-node` binary
for the host platform: prebuilt binaries cover 64-bit Raspberry Pi OS
(Pi 4/5, `linux-arm64`), but *not* 32-bit `armv7` (`linux-arm`); if no
matching binary is available, CW3's model fails to load and that failure
is surfaced as an error banner while CW3 is selected, rather than
silently decoding nothing. Bundling this model is also why the project as
a whole is now AGPL-3.0-only — see "Licence" below. See
`docs/ui-notes.md`'s "CW decoder" section, `src/audio/hamfist-cw-decoder.js`'s
and `src/audio/deepcw-decoder.js`'s own doc comments for the full
comparison.

**RTTY decoder**: activates automatically whenever mode is RTTY, decoding
Baudot/ITA2 from the radio's own RX audio server-side (same
`AUDIO_RX_DEVICE` dependency as the CW decoder) and streaming text to a
scrolling ticker under the S-meter, the same presentation as CW's own. The
RF scope also draws a second dashed marker while RTTY is active: a blue
dashed line 170Hz below the tuned-frequency marker (which stays its usual
green), marking the mark/space shift — trace-only, like the tuning marker
itself, not drawn into the waterfall. Clicking to tune the scope while in
RTTY mode also sets the exact clicked frequency rather than snapping to
the nearest kHz, since RTTY's tones are packed too closely together for a
1kHz snap to reliably land where intended. A "Reverse" checkbox next to
the ticker swaps which tone (mark/space) the decoder treats as which —
RTTY polarity genuinely isn't predictable from the radio's mode alone (it
depends on both stations' equipment), so a signal using the opposite
polarity from the decoder's assumption previously decoded nothing at all;
see `docs/ui-notes.md`'s "Real bug found" writeup for the full story.
Unchecked by default.

#### FT8 and FT4 internals

**FT8 (RX + manual TX)**: since the IC-7300 has no native "FT8" CI-V
mode — the radio only ever sees `USB` — FT8 is an app-level concept
layered on top: opening the FT8 panel puts the radio on USB and starts
decoding 15-second, UTC-slot-aligned band activity from the same RX
audio the CW decoder and voice RX use, showing decoded callsigns/grids/
reports in a band-activity table. Selecting FT8 (and any subsequent band
change while it's active) auto-tunes the dial to that band's standard
FT8 calling frequency. Every transmission is started by the operator:
you compose or pick a message and send it, and the app keys PTT itself
and plays the encoded tone out at the next slot boundary. The guided QSO
sequence (below) suggests each reply, but it never sends one by itself.
Full WSJT-X-style auto-sequencing, where the software decides *and*
transmits each step of a QSO, is deliberately not built: the operator
supervises every transmission. See `docs/ui-notes.md` for the reasoning.
Decoding is
CPU-heavy (real seconds per slot on a busy band), so it runs in a
background worker thread, not the main server process, to avoid
stalling CI-V/audio/WebSocket handling. While the FT8 panel is open, the
RF scope display is replaced by a live spectrum/waterfall computed with
a real FFT of the RX audio itself (0-3000Hz above the dial, matching
WSJT-X's own FT8 display exactly, updated a few times a second) rather
than a crop of the radio's coarser CI-V sweep — see `docs/ui-notes.md`
for the full pipeline. Uses
[`@e04/ft8ts`](https://www.npmjs.com/package/@e04/ft8ts) — see
**Licence** below for what that means for this project. Entering FT8 mode
also turns on the IC-7300's separate **DATA MODE** setting (not just the
`USB` operating mode) — required for the radio to actually source TX
audio from the USB connection rather than the front-panel mic. **If FT8
transmissions still aren't being heard by other stations, check on the
radio itself: Menu > Set > Connectors > MOD Input, and confirm the "DATA
ON" entry (not just "DATA OFF") is set to USB** — this is a menu setting
CI-V cannot change remotely; see `docs/civ-notes.md`'s "DATA MODE"
section for the full story. PTT is held for
the encoded waveform's nominal playback duration *plus* a
`PTT_RELEASE_MARGIN_MS` (300ms default, `src/audio/ft8-bridge.js`) safety
margin before releasing, since handing PCM to the ALSA playback pipe
doesn't mean it's already reached the speaker — releasing PTT too early
truncates the tail of the transmission; see `docs/ui-notes.md`'s "Real bug
found" writeup for the full story.

The FT8 and FT4 transmit audio fades in and out, which avoids key clicks:
the encoder applies WSJT-X's raised-cosine ramp (about 16 ms for FT8 and
40 ms for FT4), and a test checks it survives the resampling to 48 kHz.

**Guided FT8 QSOs**: with `STATION_CALLSIGN`/`STATION_GRID` configured
(see above), the FT8 composer starts each session with a default
`CQ {CALLSIGN} {MAIDENHEAD}` message, and `src/client/ft8-qso.js` drives
the standard FT8 exchange as a guided sequence: clicking a decoded CQ (or
sending your own CQ and having someone answer it) prefills the next
message the standard exchange calls for at each step — grid, then signal
report, then acknowledgement, then RRR73/73 — as each reply is actually
decoded, tracking one QSO at a time. The rows belonging to the
in-progress QSO are highlighted in the band-activity table, and its
frequency is marked on the FT8 spectrum and used to target that QSO's own
replies (standard operating practice: reply on the frequency the other
station is actually listening on, not always your own calling
frequency), all via the optional `freqHz` on `sendFt8` (see the protocol
section below). The same targeting is available manually: hovering the
FT8 spectrum shows a 50Hz-snapped frequency tag, and clicking it sets that
as the next transmission's frequency (marked with the same amber marker
used for an in-progress guided QSO). Absent a guided QSO or a manual
click, a fresh CQ goes out at a default TX frequency of **1500Hz**,
tracked per-session: clicking a new frequency on the spectrum updates
that default too, so it sticks for the rest of the session (until the
page is reloaded) rather than reverting after the next send — see
`docs/ui-notes.md`'s "Default FT8 TX frequency" note. This is still guidance, not automation: every suggested
message still has to be reviewed and sent by the operator, same as any
other composer text — see `docs/ui-notes.md`'s "What's still Phase 3
(explicitly not built)" note on why full auto-sequencing (deciding *and
transmitting* without a human per message) is a deliberate scope
boundary, not a missing feature.

#### Audio levels, HTTPS, several browsers and the screen

- **Microphone access (PTT/TX audio) requires HTTPS** when accessing from
  any device other than the Pi itself — over plain HTTP on a LAN address,
  `navigator.mediaDevices` is unavailable entirely in the browser, not
  just degraded. RX (speaker) audio and everything else works fine over
  plain HTTP. The server supports TLS directly via `TLS_CERT_PATH`/
  `TLS_KEY_PATH` env vars — see `docs/pwa-notes.md` for cert generation
  options and trade-offs.
- Service worker/installability also wants HTTPS, but degrades gracefully
  (`docs/pwa-notes.md`).
- No arbitration between multiple clients transmitting simultaneously
  (`docs/ui-notes.md`) — everyone has equal control.
- **USB audio levels are maxed on every server start**, on both sides of
  the link: the Linux/ALSA side (best-effort, via `amixer`) so the USB
  codec doesn't get left at some unpredictable gain — see
  `docs/audio-notes.md` for how to disable this — *and* the radio's own
  internal levels for the same signal path (CI-V `1A 05 00 60`/`00 65`,
  "AF output level to ACC/USB"/"MOD input level from USB" — see
  `docs/civ-notes.md`, and `CIV_MAXIMIZE_USB_LEVELS` above to disable
  just that half). A real caveat either way: 100% capture/level risks
  clipping on transmit depending on your radio's own input sensitivity,
  worth checking your actual TX audio quality.

The page also requests a **Screen Wake Lock** as soon as it loads, so a
phone's own screen timeout doesn't interrupt an operator mid-QSO while
they're just listening/watching rather than actively touching the
screen — re-requested automatically whenever the page becomes visible
again after being backgrounded (the browser force-releases the lock
while hidden). Requires a secure context (`https://`, same as the
service worker — see `docs/pwa-notes.md`) and a browser that implements
the API; degrades to the phone's normal screen-timeout behavior
otherwise, with no other effect on the app. See `docs/ui-notes.md`.

#### Compressed audio

The server encodes each compressed format once for all the browsers that
use it, and only while one does. On a Raspberry Pi 4 the Opus encoder
should take a few per cent of one core (it took 1% on a desktop). The
codec code that both ends share is `src/client/audio-codec.js`.

### WebSocket protocol

Plain JSON text frames carry the control protocol; binary frames carry
audio and scope data (tagged, see `docs/ui-notes.md`), multiplexed on the
same connection. The server pings each browser every 15 seconds and drops
one that didn't answer the last ping (browsers answer pings by
themselves). Only the page PiRO serves may connect (the `Origin` header
must match the `Host`), plus any `ALLOWED_ORIGINS`. A message from a
browser may be at most 8 MiB (the largest real one, an EasyPal picture,
is under 6 MB); a bigger one closes that browser's connection (code 1009).
`setFrequency` takes a frequency in Hz from 1 to 9,999,999,999 (CI-V's 10
digits), rounded to whole Hz; whether the radio covers it is up to the
radio. `setDigitalTxGain` (`{db}`) sets the software drive on PiRO’s
generated digital audio; it is validated to the attenuation range (0 dB down
to `DIGITAL_TX_GAIN_MIN_DB`), kept as one shared value for the radio,
broadcast as `digital-tx-gain`, and included in the `connected` snapshot as
`digitalTxGainDb`. `cwKey` (`{session, t, d}`) is one CW paddle element: the server
holds it `CW_PADDLE_DELAY_MS` and keys it on its own clock; `cw-keying`
(`{active}`) is broadcast when the paddle starts and stops keying.
`transmitting` (`{active}`, also in the `connected` snapshot) is broadcast
when the radio starts or stops being, or maybe being, on the air: PTT on, an
unconfirmed PTT release, the CW paddle keying or CW text being sent. While
it is active, requests that change a radio setting or the app mode
(`setFrequency`, `setMode`, `setDataMode`, `setFilter`, `setTxPower`,
`setRxGain`, `setPreamp`, `setNoiseReduction`, `setNoiseBlanker`,
`setNotch`, `setTuner`, `setScopeSpan`, and `set…Active` when it would
change the mode) are refused with "Can't change that while transmitting."
`radio-answering` (`{answering}`, also `radioAnswering` in the `connected`
snapshot) is broadcast when the radio stops answering CI-V (several
requests in a row timed out, none answered for 30 s) and when it answers
again; requests are still tried meanwhile.
The `connected` snapshot's `idleLogout` (`{minutes, url}`, from
`IDLE_LOGOUT_MINUTES` and `IDLE_LOGOUT_URL`; `minutes` 0 is off) tells the
browser to close its connection and go to `url` after that long with no
input.
With `LOGIN_PROXY` on, every HTTP request and the WebSocket need a
signed-in user from the login proxy (`X-Forwarded-User` or
`X-Forwarded-Email`) and must come from this Pi; the WebSocket is only
accepted on `/`. Anything else gets 401.
`lan-control` (`{active, client}`, also `lanControl` in the `connected`
snapshot) is broadcast when a program on the Icom LAN server takes or
gives back the radio; while active, every request is refused with
"Paused: <client> has control of the radio over the LAN." and microphone
audio is ignored. Live binary frames (audio, scope lines, spectra) are skipped for a
browser with more than `LIVE_BACKLOG_BYTES` waiting (128 kB on raw audio,
32 kB on compressed) until it is under a quarter of that; picture frames
(SSTV, fax, Feld-Hell) and JSON are always sent. See `src/server/protocol.js` for the full JSON message
shapes.

- **Control (JSON, text frames)**: requests (`getFrequency`,
  `setFrequency`, `getMode`, `setMode`, `setDataMode`, `getDataMode`,
  `setPtt`, `getSMeter`, `getSWR`, `getAlc`,
  `setScopeBand`, `setScopeSpan`, `setPreamp`, `getPreamp`,
  `setNoiseReduction`, `getNoiseReduction`, `setNoiseBlanker`,
  `getNoiseBlanker`, `setNotch`, `getNotch`, `setFilter`, `getFilter`,
  `setTuner`, `getTuner`, `setTxPower`, `getTxPower`, `setRxGain`,
  `getRxGain`, `setFt8Active`, `sendFt8`, `sendTty`, `abortTty`, `setJttyActive`,
  `setOliviaActive`, `setVaraActive`, `vara`, `setHellActive`, `setSstvActive`, `endSstvPicture`, `getSstvPictures`,
  `sendSstv`, `abortSstv`, `setWsprActive`, `setWsprTx`, `getBandConditions`)
  correlated by `id`; events (`connected`, `clients`, `frequency`, `mode`, `data-mode`, `ptt`,
  `ptt-timeout`, `cw-text`, `ft8-decodes`, `ft8-tx-status`, `tty-tx-status`,
  `jtty-text`, `olivia-text`, `vara-status`, `vara-text`, `rig-error`, `audio-error`, `scope-error`)
  broadcast without an `id`. The `connected` snapshot carries `clients`,
  how many browsers are connected (this one included); a `clients`
  broadcast (`{count}`) goes to the others whenever a browser connects or
  disconnects. `setFt8Active` arms/disarms RX decoding
  (sent when the client opens/closes the FT8 panel); `sendFt8`
  (`{message, freqHz?}`) queues a message for transmission at the next
  15-second slot boundary and returns immediately — the actual outcome
  (including the actual `freqHz` transmitted at) arrives later as an
  `ft8-tx-status` broadcast (`scheduled` → `sending` → `sent`/`error`).
  The optional `freqHz` targets a specific audio frequency instead of the
  server's own default — used by the guided QSO sequencer (see above) so
  a reply goes out at the frequency the other station is actually
  listening on, rather than always this app's one fixed calling
  frequency. See `src/server/protocol.js` for the exact
  `ft8-decodes`/`ft8-tx-status` payload shapes. `sendTty`
  (`{mode: 'RTTY'|'JTTY'|'OLIVIA'|'HELL', text, freqHz?}`) encodes and transmits straight
  away (none of these modes is slotted); progress arrives as `tty-tx-status`
  broadcasts (`sending` → `sent`/`aborted`/`error`), and `abortTty` cuts a
  running transmission short. `setJttyActive` (`{active, txHz?}`) starts and stops
  JTTY decoding and sets the transmit audio frequency (lowest tone) every
  browser shows; decoded messages arrive as `jtty-text` broadcasts
  (`{id, freqHz, snr, text, status: 'growing'|'complete'|'expired', time,
  startTime}`, times in epoch ms), re-sent with the same `id` as a message grows.
  `setOliviaActive` (`{active, centreHz?}`) starts and stops Olivia decoding
  and sets the centre frequency (sending it again retunes); decoded text
  arrives as `olivia-text` broadcasts (`{text, snr, freqOffsetHz, centreHz,
  time}`, a block of up to three characters at a time).
  `setSttEnabled` (`{enabled}`) is the STT checkbox. The state is the
  connect snapshot's `stt` and the `stt-status` broadcast (`{available,
  reason, enabled, engine: 'local'|'remote'|'deepgram'|null, phase:
  'off'|'starting'|'listening'|'paused'|'error', note, busy, waiting,
  voice, last}`; `voice` is true in a voice mode, where the page shows the
  checkbox);
  each transcribed over (or piece of a long one) arrives as `stt-text`
  (`{id, overId, part, time, durationSec, text, words: [{w, p, low?}],
  callsigns, seconds}`; pieces of one over share `overId`), and a page that
  connects is sent `{replace: true, overs}`.
  `setJs8Active` (`{active, txHz?}`) starts and stops JS8 and sets the
  transmit offset every browser shows. `js8` (`{action:
  'send'|'cq'|'stop', text?}`) queues a message (or a CQ) for the next
  slot, or stops one; it answers `{frames, startsAt}`, or fails with a
  reason (JS8 off, no `STATION_CALLSIGN`, a message still going, too
  long). JS8's state is the connect snapshot's `js8` and the `js8-status`
  broadcast (`{available, reason, callsign, grid, canTransmit, txHz,
  sending: {text, frames, sent, total, startsAt}|null, keyed, decoding}`).
  Each slot's decodes, and each own frame as it goes, arrive as
  `js8-decodes` (`{slotStartMs, dialHz, decodes: [{freq, dt, snr, text,
  first, last, from?, to?, cmd?, num?, grid?, cq?, heartbeat?, own?}]}`);
  a page that connects is sent `{replace: true, decodes}`, the recent ones.
  `setVaraActive` (`{active}`) starts and stops the VARA chat modem. While
  it runs it listens for calls and keys PTT itself. `vara` (`{action:
  'cq'|'connect'|'disconnect'|'send', call?, text?}`) drives it: a CQ
  frame, a call to `call`, the end of a QSO (or of calling), or `text`
  sent as one line. It fails, with a reason, if VARA isn't running or the
  action doesn't fit (`send` with no QSO). The modem's state is the connect
  snapshot's `vara` and the `vara-status` broadcast (`{available, reason,
  callsign, bw, state: 'off'|'starting'|'listening'|'calling'|'connected'|
  'disconnecting', peer, linkBw, pending, busy, ptt, sn, bitrate, buffer,
  heard: [{call, raw, slot, offsetHz, beacon, bw, sn, time}]}`; `call` without
  a VarAC slot suffix, `raw` as heard). The conversation goes out as `vara-text`
  (`{text, own, note, time}`: received text, own text, or a note about the
  link); a page that connects is sent `{replace: true, segments}`, the
  conversation so far.
  `setHellActive` (`{active, toneHz?}`) starts and stops the Feld-Hell
  receiver and sets its tone; the picture arrives as binary
  `BINARY_TYPE.HELL_COLUMNS` frames (below), and the text read from it as
  `hell-text` broadcasts (`{text, time}`: the new characters; with
  `replace: true`, sent to a page that has just connected, the recent text).
  `setSstvActive` (`{active}`) starts and stops the SSTV receiver. A
  picture is announced by an `sstv-start` broadcast (`{id, mode, name,
  width, lines, lineHeight, shiftHz, time}`), its lines follow as binary
  `BINARY_TYPE.SSTV_LINE` frames, and it ends with `sstv-picture` (the same
  fields plus `endTime, complete, linesReceived, slantDeg, png`, the
  slant-corrected picture as base64 PNG). `endSstvPicture` ends the picture
  in progress; `getSstvPictures` returns the recent ones. An `sstv-fsk-id`
  broadcast (`{id, time, text}`) adds the sender's FSK ID to a received
  picture. `sendSstv` (`{rgb, width, height}`: base64 RGB at the size in the
  connect snapshot's `sstvTx`) transmits a picture in `SSTV_TX_MODE` with
  the IDs; progress arrives as `sstv-tx-status` broadcasts (`encoding` →
  `sending` → `sent`/`aborted`/`error`), and `abortSstv` stops it. `sending`
  also carries `elapsedSec`, a `timeline` of the parts (`headerSec,
  pictureSec, fskSec, gapSec, cwSec, totalSec`), the picture's `lines` and
  the picture itself (`png`); a page that connects during a transmission is
  sent the current status, with `elapsedSec` how far in it is.
  `sendEasypal` (`{jpeg}`, base64, at most 4 MB) sends a picture with the
  `EASYPAL_TX_*` settings (the connect snapshot's `easypalTx`: `{mode,
  bandwidth, qam, protection, interleave, rs, seconds, bytesPerSecond,
  maxWidth, maxHeight, callsign}`); `abortEasypal` stops it. Progress goes
  out as `easypal-tx-status` (`{status:
  'preparing'|'sending'|'sent'|'aborted'|'error', durationSec, startTime,
  elapsedSec, fileName, bytes, width, height, quality, jpeg, error}`); a
  page that connects while it is sending gets the current status. The sent
  picture is then broadcast as an `easypal-picture` with `own: true`.
  `setEasypalActive` (`{active}`) starts and stops the EasyPal receiver.
  Its state goes out as `easypal-status` (`{state:
  'idle'|'listening'|'sync'|'receiving', snr, mode, callsign, offsetHz,
  file}`, also the connect snapshot's `easypal`), the top of a JPEG coming
  in as `easypal-preview` (`{transportId, fileName, mime, data}`), and each
  file received as `easypal-picture` (`{id, transportId, time, fileName,
  callsign, mode, snr, segments, recovered, size, mime, data, width,
  height, text}`; JPEG 2000 is sent as a JPEG at most 1600 pixels across). `getEasypalPictures` returns
  the kept files and the current preview.
  `setFaxActive` (`{active}`) starts and stops the radiofax receiver;
  `faxStartNow` starts a chart without a start signal and `faxStop` ends
  one. Receiver state goes out as `fax-status` (`{state:
  'idle'|'listening'|'phasing'|'receiving', lines, clockPpm}`, also the
  connect snapshot's `fax`). A chart is announced by `fax-start` (`{id,
  width, lpm, ioc, phased, clockPpm, time}`), its lines follow as binary
  `BINARY_TYPE.FAX_LINE` frames (chart id, line, width, one grey byte per
  pixel), and it ends with `fax-picture` (`{id, width, lines, time,
  endTime, complete, reason, phased, clockPpm, png}`, a greyscale PNG).
  `getFaxPictures` returns the kept charts and the one coming in so far.
  `setWsprActive` (`{active}`) turns WSPR on and off; `setWsprTx`
  (`{enabled?, txHz?}`) turns WSPR transmit on and off and sets its audio
  frequency (1410-1590 Hz). WSPR's state is the connect snapshot's `wspr`
  and the `wspr-status` broadcast (`{phase: 'idle'|'rx'|'tx', slotStartMs,
  slotEndMs, txEnabled, txHz, txPct, canTransmit, txMessage, txReason?,
  nextTx, upload, uploadStatus, unattended, unattendedBand, bandCycle,
  cycleBands, bandMinutes, tuning, decoding, lastSlotStartMs,
  lastDecodeCount}`). Each decoded slot arrives as a `wspr-decodes`
  broadcast (`{slotStartMs, dialHz, decodes: [{snr, dt, audioHz, drift,
  message, callsign, grid, dbm, type}]}`; with `replace: true`, sent to a
  page that has just connected, the recent spots of every slot).
  `getBandConditions` returns the Current conditions table: `{grid,
  squares, myWindowMin, localWindowMin, localUpdatedMs, localError,
  myError, tags, bands: [{band, myQth: {tag, rangeKm?, stations?, slots?,
  lastMs?}, local: {tag, rangeKm?, stations?, reporters?}}]}`.
  An `app-modes` broadcast (`{ft8Active, freeDvActive, jttyActive, jttyTxHz,
  oliviaActive, oliviaCentreHz, varaActive, hellActive, hellToneHz, sstvActive,
  wsprActive, faxActive}`) goes to the other browsers after any
  `setFt8Active`, `setFreeDvActive`, `setJttyActive`, `setOliviaActive`,
  `setVaraActive`, `setHellActive`, `setSstvActive`, `setWsprActive` or `setFaxActive`, so they show the same mode; the
  connect snapshot has the same fields.
  `sendCw` (`{text, wpm?}`) sends text with the radio's CW keyer;
  progress arrives as `cw-tx-status` broadcasts (`sending` →
  `sent`/`aborted`/`error`, with the text as sent, `wpm`, `durationSec`
  and any `dropped` characters), and `abortCw` stops it.
  `postNote` (`{text}`, up to 200 characters) adds an operator note; the
  connect snapshot's `notes` and the `notes` broadcast (`{notes, posted?,
  cleared?}`) carry the three most recent (`{id, text, time}`, newest
  last). `posted` is set only for a newly added note, which the browsers
  chime for.
- **Audio (binary frames, tagged `BINARY_TYPE.AUDIO`)**: raw 16-bit PCM
  at the server's rate in both directions — no framing/codec requirement,
  chunk sizes are whatever arrives. The default for every browser.
- **Compressed audio (binary frames, tagged `BINARY_TYPE.AUDIO_OPUS` or
  `BINARY_TYPE.AUDIO_ADPCM`)**: a browser asks for one format for its RX
  audio with `setAudioCodec` (`{codec: 'pcm'|'opus'|'adpcm'}`, replies
  `{codec}`); it applies to that browser only and is forgotten when it
  disconnects. Each frame is 20 ms: one Opus packet (16 kHz audio) or one
  12 kHz IMA ADPCM frame (a 4-byte header with the first sample and step
  index, then 4 bits a sample). Mic audio may be sent in any of the three.
  The connect snapshot's `audio.codecs` lists what the server can send,
  and `audio.opusBitrate` the Opus rate. The format code is shared by both
  ends: `src/client/audio-codec.js`.
- **Voice squelch**: `setVoiceSquelch` (`{enabled}`) switches it for
  everyone; the reply and the `voice-squelch` broadcast carry
  `{enabled, active}` (`active`: on and in a voice mode), and the connect
  snapshot has `voiceSquelch`.
- **Scope (binary frames, tagged `BINARY_TYPE.SCOPE_LINE`,
  server→client only)**: one reassembled spectrum line per frame — see
  `src/server/scope-bridge.js` for the exact header format.
- **SSTV lines (binary frames, tagged `BINARY_TYPE.SSTV_LINE`,
  server→client only)**: one received line as it arrives — picture id,
  line number, width, then RGB; see `src/server/protocol.js`.
- **Radiofax lines (binary frames, tagged `BINARY_TYPE.FAX_LINE`,
  server→client only)**: one received chart line — chart id, line number,
  width, then one grey byte per pixel; see `src/server/protocol.js`.
- **Feld-Hell picture (binary frames, tagged `BINARY_TYPE.HELL_COLUMNS`,
  server→client only)**: received columns, about ten frames a second —
  rows per column, column count, tone, then the columns' ink values; see
  `src/server/protocol.js`.

### Testing

- `npm test` runs every test that needs no hardware. It must pass before
  a commit. It runs each `test/*.test.js` and `test/*.test.mjs` file in
  its own process (`test/run-all.js`), carries on after a failure, and
  lists the failures at the end. A new test file is picked up by its
  name; there is no list to edit.
- `npm test -- deepcw lan` runs only the files whose names contain one of
  the words given.
- GitHub Actions runs the same tests on every pull request and every push
  to `main`, on Node 20 and 22 (`.github/workflows/test.yml`). It uses
  `npm run test:ci`, which runs a failed file once more. A file that
  passes the second time is shown as a "flaky" warning; one that fails
  both times fails the check. `TEST_RETRIES=0` turns the retry off.
- `test/manual-tty-ui.js` drives the real web app in headless Chromium
  against a real ControlServer with a stub radio, with several browsers at
  once. It is not part of `npm test`; run it for any UI change. It needs
  Playwright (set `NODE_PATH` to a Playwright install) and `CHROMIUM_PATH`.
  `test/manual-audio-ui.js` does the same for compressed audio and the
  squelch.
- The other `test/manual-*.js` scripts talk to a real radio (see
  [Hardware diagnostics](#hardware-diagnostics)).
- Nothing counts as tested on air until it has been used on the air. The
  docs say "not tested on air" for anything that transmits until then.

The test files:

```
  icom-lan-core.test.js   the IC-7300MK2 LAN driver against a local UDP
                           stand-in radio: packets, login, the CI-V time-out
                           (0032) check that blocks transmitting, audio
                           drain on PTT-off, link loss, and CW paddle
                           elements skipping the 0032 and mode reads within
                           a burst
  lan-startup.test.js     the server started with CIV_CONNECTION=lan, in its
                           own process: the LAN settings are checked, the
                           time-out warning reaches every browser, a lost
                           link exits non-zero so systemd restarts it, a
                           VARA CQ is sent over the stand-in radio,
                           shutdown cannot rekey after emergency PTT off,
                           malformed mic packets are rejected while keyed,
                           the rigctl port reads and tunes the radio, and
                           a client of the Icom LAN server reaches the
                           radio through PiRO while PiRO is paused
  emergency-unkey.test.js queued and later PTT, CW text and tuner starts
                           cancelled by emergency unkey, over USB and LAN;
                           OFF, STOP and settings cleanup still work
  rigctl-server.test.js   the Hamlib-style rigctl port with a real
                           ControlServer: rigctld's replies byte for byte,
                           mode and DATA mode, levels as the browser shows
                           them, changes refused while transmitting, PTT
                           only when allowed and released on disconnect,
                           and Hamlib's own client (rigctl -m 2) if
                           installed
  radio-answering.test.js the radio stopping answering CI-V: said only
                           after 3 timeouts in a row with no answer for a
                           while, once, and cleared by the next answer;
                           ControlServer's event and snapshot; and the
                           optional restart (radio-watch.js)
  icom-lan-server.test.js the Icom LAN server with PiRO's own LAN client
                           and a stand-in IC-7300 on a real CivDriver:
                           login, PiRO paused and refusing everything, CI-V
                           both ways without the USB echo, scope data,
                           audio both ways, one client at a time, unkeying
                           when the client leaves or goes quiet, the
                           10-minute limit, the codecs, and PiRO's own MK2
                           driver through it
  frame.test.js           unit tests for CI-V framing/BCD, no hardware needed;
                           numbers that would encode as garbage are refused
  scope.test.js           unit tests for scope waveform decoding/reassembly,
                           synthetic frames, no hardware needed
  civ-driver.test.js      CivDriver integration tests against a fake serial
                           transport: request/reply matching (incl. the
                           subCmd disambiguation fix), scope-line wiring,
                           scope span/mode/band-range commands, and the
                           emergency PTT off sent ahead of the queue;
                           the queue: PTT off goes before polling but never
                           before an earlier PTT on, late OK/NG replies are
                           dropped, and the queue limit
  data-mode-guard.test.js DATA mode confirmed before PTT (read back, retried,
                           settle time) and watched during a transmission
  ws-server.test.js       integration test for the control layer, stubbed
                           CivDriver, no hardware needed; also PTT released
                           when its browser disconnects or misses pings,
                           the WebSocket Origin check, the message size
                           limit, setFrequency refusing bad numbers, and
                           backpressure (live frames skipped for a browser
                           that is behind, pictures and JSON never; a real
                           stalled client keeps the server's backlog at the
                           limit while another gets every frame)
  pcm-framer.test.js      unit tests for PCM frame accumulation
  opus-codec.test.js      real Opus encode/decode round-trip tests (WASM,
                           no hardware needed)
  audio-codec.test.mjs    compressed audio shared by browser and server:
                           ADPCM round trip and edge cases, the streaming
                           resampler (counts, level, anti-aliasing), frame
                           buffering, and which page addresses count as LAN
  voice-squelch.test.js   the voice squelch on synthetic radio audio: shut
                           on noise (with AGC swings and static crashes),
                           a carrier, a keyed carrier and two beating
                           carriers; open from the start of an over at 10,
                           0 and -3 dB SNR and when mistuned, shut 1.5 s
                           after; the output exact and click-free
  mixer.test.js           unit tests for the ALSA mixer helper against an
                           injected fake execFile, no real amixer needed
  audio-bridge.test.js    integration test for the audio bridge: raw PCM,
                           per-browser Opus and ADPCM (sizes, the tone
                           decoded back, mic audio decoded and resampled,
                           encoders only while wanted, RADE's muted path,
                           all three formats sent through backpressure),
                           and the startup volume-maximizing behavior: real
                           WebSocket, fake ALSA I/O, tagged binary frame format
  audio-mic-boundary.test.js microphone sample alignment, packet size and
                           contained playback/observer errors
  scope-bridge.test.js    integration test for the scope bridge: real
                           WebSocket, tagged binary frame encode/decode
                           round-trip, coexistence with audio frames
  static-server.test.js   static file server tests: content types, 404s,
                           path-traversal protection, malformed URLs (400,
                           server keeps running)
  login-proxy.test.js     the login: off by default (no login needed);
                           with LOGIN_PROXY on, loopback only, 401 without
                           a signed-in user, the logged-out page the only
                           exception, WebSocket only on /, unsafe settings
                           refused; WS_HOST; idleLogout in the snapshot;
                           the service worker (page loads from the network
                           first, cache offline, /oauth2/ never handled)
  idle-logout.test.mjs    the browser's idle logout with a fake clock
                           (warning, tap, logout once, a phone that slept)
                           and its login check after failed connects
  tls-server.test.js      confirms the server actually works over
                           HTTPS/WSS when TLS_CERT_PATH/TLS_KEY_PATH are set
  lan-paddle-preparation.test.js  native CW cold preparation, scheduled edges and preparation cancellation
  cw-reverse-mode.test.js  real driver reverse-CW text/paddle support and non-CW rejection
  vara-release-order.test.js  VARA QSY waits for confirmed release, failures and link replacement
  run-all.js              not a test: runs every *.test.js and *.test.mjs
                           file (npm test); with npm run test:ci, a failed
                           file is run once more
  readme-version.test.js  checks the README's "Current build" number matches
                           CACHE_NAME in src/client/sw.js
  scope-display.test.mjs  unit tests for the client's waterfall color
                           mapping, tuning marker, click-to-tune math
                           (including the nearest-kHz snapping applied to
                           both the click and its hover-tooltip preview),
                           and 50kHz division ticks — genuinely executes
                           src/client/scope.js in Node (see docs/ui-notes.md)
  smeter.test.mjs         unit tests for the S-meter bucket logic —
                           genuinely executes src/client/smeter.js in Node
  vswr.test.mjs           unit tests for the VSWR raw-value conversion
                           and color zones — genuinely executes
                           src/client/vswr.js in Node, including a full
                           monotonicity sweep across all 256 raw values
  meter-modes.test.mjs    the meter's S-meter / SWR / ALC displays (cycling,
                           SWR while transmitting, the legends, segments
                           and colours) and the Mic gain curve (scaling,
                           peaks rounded off, never folding back)
  cw-decoder.test.js      unit tests for the CW decoder's DSP/timing —
                           Goertzel tone detection, morse lookup, full
                           end-to-end decoding of synthetic generated
                           audio (clean, noisy at fixed deterministic
                           seeds, and a sudden speed change), and the
                           self-calibrating auto pitch-detection feature
                           (locks onto the actual tone frequency from a
                           wrong starting pitch, ignores broadband noise,
                           can be disabled, and clears its state on
                           reset()) — including regression tests for the
                           real bugs found while building all of it
  hamfist-cw-decoder.test.js
                           unit tests for "CW2", the alternative FFT
                           multi-channel/beam-search CW decoder ported
                           from Jonathan Dawson's "Hamfist" project —
                           morse binary-tree lookup, dictionary
                           autocorrect/callsign validation, the element/
                           gap pre-filter, and full end-to-end decoding
                           of synthetic generated audio
  deepcw-decoder.test.js  unit tests for "CW3", the neural-network/CTC
                           CW decoder ported from e04/deepcw-engine —
                           bundled model/metadata load correctly, the
                           5-20s windowSeconds clamp, full end-to-end
                           decoding of a synthetic "PARIS" signal through
                           the real ONNX model, silence producing no
                           output, reset() clearing buffered state
                           without reloading the model, API parity
                           (setPitch()/estimatedWpm) with CW1/CW2, the
                           faster DFT bit-for-bit the same, and the worker
                           thread: the same text, the main thread free
                           while it decodes, a missing model reported
  deepcw-close.test.js    closing CW3 during its model load or an
                           inference, each in its own Node process: the
                           process must not abort (issue #81), and
                           CwDecoderBridge.stop() waits for the worker
  cw-decoder-bridge.test.js
                           unit tests for the server-side bridge's
                           mode/PTT-driven attach-to-PCM-stream logic,
                           its RIG_ERROR broadcast on a failed CW-pitch
                           read, and CW1/CW2/CW3 decoder-variant switching
                           (only the active decoder is fed PCM/
                           broadcasts, switching resets the newly-active
                           one, and CW3's 'error' event — e.g. a missing
                           onnxruntime-node binary — only broadcasts
                           AUDIO_ERROR while CW3 is the active variant),
                           using stub civ/controlServer/audioBridge/
                           decoder(s) — the DSP/model itself is covered
                           above, this only tests the wiring around it
  slot-clock.test.js      unit tests for FT8's UTC 15-second slot-boundary
                           arithmetic and the SlotClock event-firing
                           behavior, against an injected fake scheduler
  resample.test.js        unit tests for the FT8 resampler: FIR filter
                           design/application, linear resampling, and the
                           real RX/TX paths — including an anti-aliasing
                           regression (a would-alias 9kHz tone vs a
                           genuine in-band reference) and a full
                           12k->48k->12k round trip
  fft.test.js             unit tests for the from-scratch radix-2 FFT
                           behind the FT8 audio-spectrum display
                           (src/audio/fft.js): power-of-two validation,
                           DC-signal energy concentration, Hann window
                           shape, bin-width/peak-location correctness for
                           a known tone, short-input zero-padding, and
                           silent-input edge cases
  rtty-encoder.test.js    RTTY AFSK encoder: Baudot shifts, frame timing, and
                           round trips through the app's own RTTY decoder
                           (both polarities, 12/48 kHz, with noise)
  jtty.test.js            JTTY transmit port checked against WSJT-X's own
                           encoder: the spec's 34-bit vectors, 401 reference
                           messages (all exchange profiles), a reference
                           waveform; see third_party/jtty/README.md
  tty-bridge.test.js      RTTY/JTTY/Olivia/Feld-Hell transmit bridge (incl. the
                           RTTY LSB-D/USB-D AFSK switching): PTT, audio, status
                           events, abort, refusals, stub radio and ALSA
  cw-tx-bridge.test.js    CW text through the radio's keyer: speed and
                           break-in set and put back, 30-character pieces,
                           buffer-full retries, Stop, refusals, timing
  cw-stop-safety.test.js  real LAN driver and synthetic radio: rejected CW
                           stop on timeout, Stop and send errors; settings
                           held until actual receive, later recovery and
                           front-panel changes kept
  cw-stop-client.test.js  client Stop action stays available after an
                           uncertain CW error and resets on confirmed RX
  tx-echo.test.js         TX echo: the other browsers hear the talker, in
                           their own formats; the talker doesn't hear
                           itself; received audio held back while it
                           flows; only in voice modes and FreeDV; off with
                           TX_AUDIO_ECHO=off; end to end over WebSocket
  tx-safety.test.js       transmit safety (issues #75-#79), with a stand-in
                           radio that rejects PTT-off: release confirmed or
                           reported; settings put back only once unkeyed
                           (held, then kept if changed by hand); SSTV,
                           EasyPal, RTTY, JS8, WSPR and CW text each checked;
                           the watchdog; settings refused while transmitting
  cw-paddle-bridge.test.js  the CW paddle timed at the server: with up to
                           180 ms of network jitter every element and gap
                           keyed exactly as sent (fake clock) and within
                           2 ms on real timers; a stall moves the rest later;
                           break-in set and put back; refusals (not CW,
                           transmitting, another browser, a stuck paddle);
                           key up when the browser leaves or on stop; the
                           10-minute limit; CI-V PTT without a key line
  key-line.test.js        CW_KEY_LINE: parsing, scripts run by hand finding
                           it in /etc/piro/piro.env, and every program that
                           opens the radio's serial port passing it on
  jtty-rx.test.js         JTTY receiver: list decoder, multi-frame messages,
                           two signals, noise, gaps, chunking, and WSJT-X's
                           own 10-frame sample recording
  olivia.test.js          Olivia port checked against a reference program built
                           from fldigi's own code (160 symbol sequences, a
                           waveform, 7 receive cases), plus noise, weak
                           signals, tuning range and the 48 kHz path; see
                           third_party/olivia/README.md
  olivia-decoder-bridge.test.js  Olivia receive bridge: arming, retuning, PTT,
                           decimation, spectrum, and a real worker end to end
  vara.test.js            VARA chat: the Xara modem in WebAssembly, and two
                           VARA bridges (each with its real worker) joined by a
                           simulated channel: CQ, call, text both ways,
                           disconnect; PTT, DATA mode, the 30 s and idle limits
  stt.test.js             Speech to text: what is kept of Whisper's answer
                           (invented text, not-speech, repetition, doubtful
                           words), callsigns from phonetics, the WAV and form,
                           and the bridge with a stand-in whisper-server: an
                           over cut and sent, noise not sent, PTT and
                           non-voice modes pause it, the local server started
                           and stopped, its failure shown; Deepgram: the
                           settings, the request (keyterms, key, WAV), its
                           answer, a rejected key, the key kept out of logs,
                           DEEPGRAM_URL https:// only
  js8.test.js             JS8: the FFT, CRC-12 and LDPC code, the word list,
                           the message layer as JS8Call shows it, the
                           receiver on simulated slots (four signals, one
                           overlapping, noise), a message over several slots,
                           and the bridge with its worker: a slot decoded and
                           spotted, a message sent a frame a slot (the audio
                           played decodes), Stop, the 40-frame limit
  hell.test.js            Feld-Hell port checked against fldigi's own transmit
                           code (40 half-pixel sequences, a waveform), the
                           font, and the received picture clean, in noise,
                           off tune and via 48 kHz; see third_party/feldhell/README.md
  hell-decoder-bridge.test.js  Feld-Hell receive bridge: arming, retuning, PTT,
                           column frames, spectrum, the text read and sent
                           to a page that opens later
  hell-ocr.test.js        Feld-Hell text reader: clean, in noise (error-rate
                           limits), timing errors, off tune, no characters
                           from noise alone, a long stream
  wspr.test.js            WSPR coding against WSJT-X's wsprsim (symbols,
                           hash, message types 1-3) and the decoder on a
                           slot of audio (three signals, two 1.5 Hz apart,
                           start-time offsets, noise alone); see
                           third_party/wsjtx-wsprd/README.md
  band-conditions.test.js Current conditions: grid distances, the 3 x 3
                           squares (with wrap), band of a frequency, range
                           tags, My QTH from decoded slots (heard nothing
                           is Dismal, not listened is N/A, old slots
                           dropped), Local area from a stubbed wspr.live
                           (cache, failure keeps the last answer), no grid
  wspr-bridge.test.js     WSPR bridge: a slot decoded by the real worker,
                           wsprnet.org form fields, power held at 5 W and
                           put back, transmit planning and the audio decoded
                           back, unattended receive and putting the radio back
  sstv.test.js            SSTV receiver: all 25 modes, whole pictures, PySSTV
                           audio, mistuning, clock error (slant), noise, no
                           false pictures, signal loss; see third_party/sstv/README.md
  sstv-decoder-bridge.test.js  SSTV receive bridge with the real worker: line
                           frames, PNG, kept pictures, saving, PTT
  sstv-tx-bridge.test.js  SSTV transmit: radio sequence (DATA MODE, power, PTT),
                           the audio decoded back (picture and FSK ID), Stop,
                           refusals
  fax.test.js             radiofax receiver: start/phasing/stop signals,
                           line-up on the phasing pulse, clock errors of
                           -1000 to +300 ppm corrected, noise (10 and 3 dB),
                           Start now / Stop, a new start signal, phasing
                           with no start signal, Start now during phasing,
                           an unphased slanted chart straightened, a straight
                           chart left alone, phasing with noise-hit lines
                           (all measured, none drawn), real VMC charts
                           (satellite picture, text page) straightened,
                           noise left alone, the clock from the slant,
                           crash-hit lines mended and speckle cut while
                           strokes are kept, clean charts left alone
  easypal.test.js         EasyPal (HamDRM) receiver: QSSTV-made transmissions
                           (modes A, B, E; 4/16/64-QAM; long and short
                           interleave; JPEG, JPEG 2000, Reed-Solomon .rs2)
                           decoded exactly, with the mode, callsign and S/N;
                           noise, mistuning, a burst of static (segments
                           recovered), two transmissions in a row, no false
                           files from noise; the start of an off-air
                           recording of PiRO's own transmitter (KiwiSDR,
                           about 9 dB S/N: header, segments, callsign);
                           Reed-Solomon, CRCs, interleavers; see
                           third_party/qsstv-drm/README.md
  easypal-decoder-bridge.test.js  EasyPal bridge with the real worker:
                           status, pictures (JPEG as sent, JPEG 2000 as JPEG),
                           kept and saved, PTT, the radio set up and put back
  easypal-tx.test.js      EasyPal transmit: the transmitter decoded exactly
                           by our receiver (modes A, B, E; 4/16/64-QAM; RS2);
                           pictures fitted to the time (size and quality);
                           EASYPAL_TX_* settings; the bridge with the real
                           worker: DATA MODE, power, PTT and Stop, all put
                           back; refusals; the last browser leaving
  fax-decoder-bridge.test.js  radiofax bridge: line frames, the chart as a
                           greyscale PNG (decoded back), kept and saved, a
                           page joining part-way, PTT, unsupported rates,
                           the clock error kept across a restart, and learnt
                           from a straightened chart's slant, the radio set
                           up for fax (NR, notch, FIL1) and put back
  jtty-decoder-bridge.test.js  JTTY receive bridge: arming, PTT, decimation,
                           backlog dropping, broadcasts
  manual-tty-ui.js        optional browser test of the TTY button, text box and
                           Send/Stop, the idle logout, and an expired login
                           behind a stand-in login proxy (needs Playwright
                           and Chromium)
  manual-audio-ui.js      optional browser test of compressed audio: three
                           browsers on full, Opus (WebCodecs) and ADPCM, RX
                           played, the fake microphone sent in each format,
                           the Audio button and its remembered choice, and
                           the Squelch button (noise muted, a voice played,
                           Paused in CW), and the Mic menu (a steady test tone
                           sent at 0, -10, +6, +10 and +20 dB) (needs
                           Playwright and Chromium)
  ft8-bridge.test.js      integration tests for the FT8 RX/TX bridge:
                           attach/detach around active-state and PTT,
                           slot-boundary decode requests to a stub
                           worker, cross-slot callsign-memory carry-over,
                           the TX send/replace/error paths (including an
                           explicit freqHz targeting a specific TX
                           frequency instead of the bridge's own default,
                           and the {message, freqHz} 'ft8-send' payload
                           shape — see the guided QSO sequencer below),
                           and the audio-spectrum timer/framing/noise
                           -floor-relative color-scaling logic (via an
                           injected computeSpectrumFn stub — see
                           docs/ui-notes.md), using stub
                           civ/controlServer/audioBridge/slotClock/worker
                           — the actual DSP/codec is covered above, and
                           the real @e04/ft8ts calls are exercised
                           manually against real hardware, not unit-tested
  call-alert.test.mjs     the FT8 "someone is calling you" chime rules: what
                           counts as a call, once per caller, 2-minute quiet
                           window, no re-arming from old slots
  ft8-qso.test.mjs        unit tests for the guided FT8 QSO sequencer
                           (src/client/ft8-qso.js): parsing the standard
                           FT8 message set (CQ, reply-with-grid, signal
                           report, acknowledged report, RRR/RR73, 73),
                           formatReport()'s WSJT-X-style formatting/
                           clamping, defaultCqMessage(), row-highlight
                           matching (isRelatedToQso()), and the full
                           Ft8QsoSequencer state machine end to end in
                           both roles (replying to someone else's CQ, and
                           someone answering our own CQ — including
                           picking the strongest reply out of a pileup
                           and manually overriding that pick)
  manual-civ-test.js      manual smoke test against a real radio (CI-V only)
  manual-ws-test.js       manual smoke test against a running server, over
                           the network
  manual-scope-test.js    manual smoke test: confirms whether your specific
                           radio/firmware actually delivers scope data over
                           CI-V
  manual-scope-span-diagnostics.js
                           diagnostic tool: tries several candidate wire
                           encodings for the scope span-set command
                           directly against your hardware, using live
                           scope-line data as ground truth for whether
                           each one actually worked — for when the shipped
                           encoding (verified against a supplied worked
                           example, but still rejected on some hardware —
                           see docs/civ-notes.md) doesn't work for you
  manual-smeter-diagnostics.js
                           diagnostic tool: reads the S-meter repeatedly
                           and prints the raw reply bytes directly,
                           alongside every plausible interpretation of
                           them side by side — for when getSMeter()'s
                           byte-slicing guess (already wrong twice — see
                           docs/civ-notes.md) still doesn't match what
                           your radio's front panel shows
  manual-txpower-diagnostics.js
                           diagnostic tool: tries several candidate wire
                           encodings for the TX power set command
                           directly against your hardware — for when
                           setTxPower() is rejected (NG) on your radio.
                           Safe to run: setting the power level never
                           engages PTT or transmits anything by itself
```

### Making a change

- Bump the build with every change to the web app: `CACHE_NAME` in
  `src/client/sw.js` and the "**Current build**" line at the top of this
  README, together (`test/readme-version.test.js` checks they match). The
  new cache name makes browsers load the new files.
- Add a "### <title> (vN)" section at the end of `docs/ui-notes.md`: what
  changed, any real bug and its cause, and the tests.
- Update this README where it applies: the operator text in Part 1, the
  protocol, the test list, the environment variables, troubleshooting.
- Write docs and UI text in plain, short sentences.
- If you publish a fork, set `SOURCE_CODE_URL` to it, so the title's link
  points to the source of the version that is actually running.

### Ported code

Several modems are JavaScript ports of other programs. Each port has a
folder in `third_party/` with what was ported, what differs, how it was
checked against the original, and the original's licence notice:

| Mode | Ported from | Notes |
|---|---|---|
| JTTY | WSJT-X 3.3 | [`third_party/jtty/`](third_party/jtty/README.md) |
| Olivia | fldigi (Pawel Jalocha) | [`third_party/olivia/`](third_party/olivia/README.md) |
| Feld-Hell | fldigi | [`third_party/feldhell/`](third_party/feldhell/README.md) |
| SSTV receive | slowrx (Oona Räisänen) | [`third_party/sstv/`](third_party/sstv/README.md) |
| WSPR | wsprd and wsprsim (WSJT-X) | [`third_party/wsjtx-wsprd/`](third_party/wsjtx-wsprd/README.md) |
| EasyPal | QSSTV (and Dream) | [`third_party/qsstv-drm/`](third_party/qsstv-drm/README.md) |
| VarAC messages and CQ slots | hfmodem (W9SSJ) | [`third_party/hfmodem/`](third_party/hfmodem/README.md) |
| JS8 | JS8Call-improved (Jordan Sherer and the JS8Call-improved team) | [`third_party/js8call/`](third_party/js8call/README.md) |
| VARA HF modem | Xara (x0rro), compiled to WebAssembly, not ported | [`third_party/xara/`](third_party/xara/README.md) |
| RNNoise (patched demo) | xiph/rnnoise | [`third_party/rnnoise/`](third_party/rnnoise/README.md) |

The DeepCW and HamNoise models are in `models/`, each with its `LICENSE`
and `NOTICE.md`. Keep these notices when you change the code.

---

## Credits
Several of the cooler features in this app are built on the work of others:
- FreeDV support = https://github.com/freedv/rade_c
- FT8/FT4 support = https://github.com/e04/ft8ts
- CW 2 decoder = https://github.com/dawsonjon/HamFist
- CW 3 decoder = https://github.com/e04/web-deep-cw-decoder
- HamNoise denoiser = https://github.com/e04/HamNoise
- RNnoise denoiser = https://jmvalin.ca/demo/rnnoise/
- JTTY support = Ported to JS from https://wsjtx.github.io/wsjtx/index.html
- Olivia support = Ported to JS from Pawel Jalocha's (SP9VRC) MFSK code in fldigi, https://github.com/w1hkj/fldigi
- Feld-Hell support = Ported to JS from fldigi's Feld-Hell modem and font, https://github.com/w1hkj/fldigi
- SSTV receiver = Ported to JS from slowrx by Oona Räisänen (OH2EIQ), https://github.com/windytan/slowrx
- EasyPal (HamDRM) receiver and transmitter = Ported to JS from QSSTV by Johan Maes (ON4QZ) and M. Bos (PA0MBO), https://github.com/ON4QZ/QSSTV, whose transmitter builds on Dream by Volker Fischer (TU Darmstadt)
- WSPR support = Ported to JS from wsprd and wsprsim (K1JT, K9AN) in WSJT-X, https://wsjtx.github.io/wsjtx/index.html
- Speech to text = whisper.cpp by Georgi Gerganov and contributors (MIT), https://github.com/ggml-org/whisper.cpp, running OpenAI's Whisper models (MIT); used as a separate program, not bundled. Or Deepgram (https://deepgram.com), a paid cloud service, used through its HTTP API with your own key
- VarAC messages and slots = Ported to JS from hfmodem by Saul St John (W9SSJ), https://github.com/sstjohn/hfmodem
- JS8 = Ported to JS from JS8Call-improved by Jordan Sherer (KN4CRD) and the JS8Call-improved team, https://github.com/JS8Call-improved/JS8Call-improved
- VARA chat = Xara, an open-source VARA-compatible modem by x0rro (MIT), compiled to WebAssembly, https://github.com/x0rro/xara. VARA is by Jose Alberto Nieto Ros (EA5HVK).

## Licence

PiRO is licensed under the GNU Affero General Public License, version 3
only (AGPL-3.0-only); see [`LICENSE`](LICENSE). Some of the code and
models it includes come under other licences (AGPL, GPL, ISC, BSD,
Apache and MIT), which allow this. Their notices are in `third_party/` and
`models/`.

The AGPL asks that people who use your PiRO over a network can get its
source code. The title at the top of the page ("PiRO", or your
`SCREEN_TITLE`) is a link to it: to PiRO's repository,
<https://github.com/StevPem/piro>, unless you set `SOURCE_CODE_URL`. If you
run a copy you have changed, set `SOURCE_CODE_URL` to where your changed
source is.
