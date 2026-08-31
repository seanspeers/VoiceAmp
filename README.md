# VoiceAmp

VoiceAmp is an experimental, installable web app that turns a Mac or Windows laptop into a simple classroom voice amplifier:

```text
wireless / headset / lapel microphone
                 ↓
        Mac or Windows laptop
                 ↓
        powered external speaker
```

It has one purpose: **microphone → local browser DSP → local speaker**. There is no remote participant, WebRTC peer connection, backend, account, recording, upload, or stream.

## What it does

VoiceAmp requests a microphone with browser acoustic echo cancellation, noise suppression, and automatic gain control enabled by default. It then routes the local audio through a conservative Web Audio graph:

```text
MediaStreamSource
  → optional 90 Hz high-pass filter
  → optional subtle speech EQ
  → user-controlled gain
  → optional dynamics compressor / limiter
  → AudioContext.destination
  → selected or system audio output

Input and output meters observe parallel branches, not the live path.
```

The app starts **OFF**, and every newly acquired microphone starts **MUTED**. The user must explicitly press the large control to go **LIVE**. Going live ramps the output smoothly from silence.

Direct Web Audio is the default. `AudioContext.setSinkId()` selects the output when supported. Without it, direct system output still works. The MediaStream/HTMLMediaElement path is retained only for selecting an explicit device when only the media-element routing API exists, or for the explicit fallback comparison experiment. Minimum Latency mode never uses the fallback.

## Low-latency experiment

In **Advanced / Experimental**, choose **RAW / MINIMUM LATENCY**. This requests AEC, noise suppression, and automatic gain control OFF; disables the feedback detector; and creates only:

```text
MediaStreamSource → GainNode → AudioContext.destination
```

There is no serial analyser, filter, EQ, compressor, look-ahead limiter, or media element. Meters remain parallel observers. Capture switches remain independently available so you can add AEC, then NS, then AGC to the minimum graph. The requested OFF state is not proof that the browser delivered unprocessed audio: inspect the resulting track settings.

**PROCESSED** restores the capture/detector preferences you had before entering minimum mode. High-pass, EQ, and compressor stages are independently bypassable in processed mode. Capture, graph, and output-path changes reacquire safely and leave output MUTED; gain and device choices are retained. Detector-only changes mute and refresh track settings without reacquiring. All configurations request `latencyHint: "interactive"`, leave sample rate/channel count to the browser, and request capture `latency: { ideal: 0 }` only when advertised as supported.

**Warning:** Minimum mode bypasses compressor protection. The gain ceiling, low initial level, and STOP remain, but they are not peak limiting or feedback guarantees. Keep hardware volume very low. VoiceAmp also mutes when its tab becomes hidden, because its main-thread level observer cannot reliably run in a suspended tab.

The console shows **reported output-path latency**, never a total. Diagnostics expose capture track latency, Web Audio `baseLatency`, and `outputLatency` separately. In fallback mode, context readings do not account for the media element’s actual speaker buffering. End-to-end microphone-to-speaker latency remains unmeasured by the app.

See [LATENCY_AUDIT.md](./LATENCY_AUDIT.md) for findings and [TESTING.md](./TESTING.md#macos-wired-output-latency-experiment) for the A–F comparison and optional physical measurement protocol.

## Experimental status

VoiceAmp is a proof of concept for real-room testing. Browser audio behaviour, acoustic echo cancellation, device routing, and latency vary by browser, operating system, audio driver, and hardware. Do not treat it as life-safety equipment or a replacement for a professionally configured PA system.

The feedback detector is deliberately conservative. When enabled, it can reduce gain after sustained near-clipping levels and mute after continued extreme levels. It is a throttled main-thread observer, not a sample-accurate limiter. An optional narrow-band detector looks for strong tonal energy, but it is explicitly experimental. Neither feature is professional acoustic feedback elimination. The compressor is enabled by default but is completely bypassable for latency experiments.

## Why a headset microphone is preferred

A headset microphone stays close to the instructor’s mouth, which improves the voice-to-room-sound ratio. This usually means less gain is needed at the speaker, which helps speech clarity and increases the margin before acoustic feedback. A lapel microphone can also work, but it is farther from the mouth and may require more gain.

Built-in laptop microphones are useful for initial experiments, but they are normally the least favourable choice because they are far from the presenter and close to the laptop and room sound.

## Microphone and speaker placement

- Put the powered speaker **in front of the presenter**, aimed toward the audience.
- Keep the microphone behind the main acoustic output of the speaker whenever possible.
- Do not place the speaker behind the presenter or point it toward the microphone.
- Start at VoiceAmp’s low default level and raise it slowly while speaking normally.
- Stop immediately if you hear ringing, howling, or a rapidly growing tone.

The setup wizard shows a placement diagram and provides a low-level sound check that always begins muted.

## Why Bluetooth output is discouraged

Bluetooth speakers and headphones can introduce substantial buffering delay. That delay can make live reinforcement distracting and can change how the acoustic loop behaves. VoiceAmp allows Bluetooth where the browser exposes it, but displays a warning and recommends a wired, USB, or purpose-built low-latency speaker instead.

## Echo cancellation versus PA feedback suppression

These are related but different problems:

- **Acoustic echo cancellation (AEC)** is normally designed for calls. It tries to remove audio played by the computer from the signal sent to a remote participant.
- **PA feedback suppression** is designed to keep a live microphone-to-speaker reinforcement loop stable, often by identifying and attenuating specific frequencies.

VoiceAmp deliberately routes the captured microphone back to a local speaker so the central research question can be tested: does browser AEC remain useful in that configuration? The answer may depend on the browser and hardware. Requesting AEC does not prove it is active, and an AEC setting reported as enabled does not guarantee prevention of PA feedback.

The Advanced / Experimental panel makes AEC ON versus AEC OFF comparison easy. Changing a capture constraint stops the current path, reacquires the microphone, and returns to **MUTED**. Other settings stay unchanged.

## Browser compatibility

VoiceAmp targets:

- Chrome on macOS
- Safari on macOS, where the required APIs are supported
- Chrome on Windows
- Edge on Windows

Important limitations:

- Microphone access requires HTTPS or localhost.
- Device names are normally hidden until microphone permission is granted.
- Direct output selection depends on `AudioContext.setSinkId()`. When it is unavailable, direct system output works; a media-element fallback can select another device if its routing API is available. Diagnostics identify the active path and actual system/device choice. Minimum mode always stays direct.
- `getSupportedConstraints()`, `track.getCapabilities()`, and `track.getSettings()` do not always expose the same information. VoiceAmp shows **supported**, **requested**, **reported enabled/disabled**, and **unknown** as separate states.
- Reported input latency, `AudioContext.baseLatency`, and `AudioContext.outputLatency` may be missing or may not represent the complete audible path.
- Browser audio processing and AEC implementations can change between browser versions.

## Privacy model

**Audio stays on this device.**

VoiceAmp does not record, upload, save, or transmit microphone audio. It has no backend, cloud API, analytics, telemetry, account system, hosted fonts, CDN assets, or error-reporting service. After the static application files have loaded, the application operates locally. The service worker caches those files for offline use.

The only persistent browser values are device-local UI preferences: setup completion and light/dark mode.

## Diagnostics

The expandable Audio Diagnostics panel reports:

- browser, platform, and secure-context status;
- selected input, sample rate, channels, and reported latency;
- AEC, noise suppression, and automatic gain control as supported/requested/reported values;
- selected output, sink-routing support, AudioContext sample rate, base latency, and output latency;
- current gain, session peaks, and feedback-guard event count.

Use **Copy Diagnostics** after each test so macOS and Windows results can be compared without retyping values.

## Run locally

Requirements: Node.js 22 or newer and npm.

```bash
npm install
npm run dev
```

Open the local development URL shown by Vite. HTTP on `localhost` or `127.0.0.1` is treated as a secure context by supported browsers for microphone testing; the development server does not automatically provide HTTPS for other hosts.

Run all automated checks:

```bash
npm run check
```

Preview the production build:

```bash
npm run build
npm run preview
```

## Deploy to GitHub Pages

The repository includes `.github/workflows/deploy.yml`. The workflow tests the app, produces the static Vite build, and publishes the `dist` directory with GitHub Pages.

1. Push the project to a GitHub repository whose default branch is `main`.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **GitHub Actions** as the source.
4. Push to `main`, or run the workflow manually from the **Actions** tab.
5. Open the Pages URL over HTTPS and grant microphone permission only when ready to test.

Vite uses relative asset paths, so both user/organization Pages sites and repository sub-path Pages sites work without editing a repository name into the build configuration.

## Install and use offline

After visiting the deployed app once and allowing its static files to cache, install it from the browser’s app/install menu when available. Reload once before relying on offline use, then disconnect the network and verify that VoiceAmp opens. Microphone and local output APIs do not require a network connection.

## Perform a classroom test

Read [TESTING.md](./TESTING.md) before testing in a real room.

At a minimum:

1. Place the speaker in front of the presenter and start with its hardware level low.
2. Connect a headset microphone and a wired or USB powered speaker.
3. Complete the setup wizard and confirm the microphone meter moves while output is muted.
4. Begin the low-level test and stop immediately if ringing starts.
5. Raise the VoiceAmp level slowly while speaking normally.
6. Copy diagnostics and record perceived latency, clarity, usable volume, and feedback behaviour.
7. Repeat with AEC OFF while keeping every other variable unchanged.
8. Repeat the same procedure across the macOS and Windows browser matrix.

## Automated test coverage

The unit tests exercise the hardware-independent core:

- safe OFF startup and OFF/MUTED/LIVE transitions;
- digital gain limits;
- clipping reduction, continued-extreme-level muting, and opt-in tonal detection;
- capability interpretation without confusing requested and reported states;
- diagnostics text formatting;
- device grouping and safe selection fallback after device changes;
- supported and unsupported `setSinkId` interpretation.
- direct/minimum/fallback graph topology, parallel metering, true DSP bypass, and sink routing;
- cancellation of pending capture/playback, and closing the previous context before constructing another.

Real acoustic behaviour, browser permission UI, AEC effectiveness, hardware latency, and speaker routing still require the manual room tests in [TESTING.md](./TESTING.md).
