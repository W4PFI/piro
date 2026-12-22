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

## Other programs: the Icom LAN server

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

### Emulating a networked radio

Some programs pick the radio by its CI-V address, not its name, and offer
LAN audio only for a radio that is itself networked. SDR-Control
(macOS/iOS) is one such program, as is other software written for the
IC-7300MK2: told PiRO's address is a plain IC-7300 (`0x94`), it expects the
radio on USB and takes no audio over the LAN.

`ICOM_SERVER_EMULATE` makes the server advertise a networked model's address
instead, so the program uses PiRO's LAN audio. Give a model name or a CI-V
address, and restart PiRO:

```ini
ICOM_SERVER_EMULATE=IC-7300MK2
# or a raw CI-V address:
#ICOM_SERVER_EMULATE=0xB6
```

The program's commands still reach the real radio and its replies come back,
with the advertised address swapped in and out so the program sees the model
it asked for. A networked model polls its meters far faster than the radio's
CI-V bus can answer, so with emulation on the server paces the meter reads —
one at a time — for a steady S-meter, SWR and ALC. The "LAN input gain" such
a program sets is mapped to the IC-7300's own "MOD input level from USB", so
it sets the transmit drive.

**Tested** with SDR-Control against an IC-7300 (December 2026): frequency,
mode, PTT, Tune, the scope, transmit and receive audio, a completed FT8
contact, and the input-gain control changing the ALC. Other programs that
work this way haven't been tried.
