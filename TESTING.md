# VoiceAmp real-room testing

This guide is for controlled classroom experiments on macOS and Windows. VoiceAmp is experimental. Keep a hand near the physical speaker volume or VoiceAmp **STOP** control throughout every live test.

## Safety preparation

- Use a quiet, unoccupied room for initial tests.
- Warn everyone present that a feedback tone is possible.
- Start with the powered speaker’s hardware gain low.
- Put the speaker in front of the presenter, aimed toward the audience and away from the microphone.
- Prefer a headset microphone and wired or USB speaker.
- Know where the speaker power switch is.
- Never begin a test with VoiceAmp already LIVE. The correct initial status is **OFF**, followed by **MUTED** after microphone access.

## Keep each comparison controlled

For an AEC ON versus AEC OFF comparison, do not change the microphone, speaker, device placement, physical speaker gain, VoiceAmp output level, browser version, speaking position, or room. Change only the **Echo cancellation** switch. VoiceAmp will reacquire the microphone and return to **MUTED**.

Use the same short spoken passage at a consistent vocal level for every run. Mark the presenter and speaker positions with tape if possible.

## Test procedure

1. Connect the microphone and speaker before opening the app.
2. Select the expected microphone and output in the setup wizard.
3. Confirm the speaker is in front of the presenter and directed toward the audience.
4. Speak normally while VoiceAmp is **MUTED**. Confirm the mic meter moves without sustained red/near-clipping indication.
5. Press **Begin Test**. This uses a slow ramp to a low level only.
6. Stop immediately if you hear ringing, howling, repeated echoes, rapidly growing tonal sound, or uncomfortable delay.
7. If stable, finish the wizard and use the main output slider. Increase one small step at a time.
8. Find the highest usable level before instability, not the absolute loudest possible level.
9. Observe whether the feedback guard reduces output or mutes it under a controlled, cautious approach to instability. Do not intentionally provoke extreme feedback near people.
10. Open Audio Diagnostics and copy the report into the test record.
11. Record perceived latency and speech clarity immediately after each run.
12. Stop VoiceAmp and confirm the microphone-use indicator disappears before changing hardware.

## Offline and PWA check

1. Load the deployed app once while online.
2. Reload it and, if offered, install it from the browser menu.
3. Disconnect Wi-Fi and any wired network.
4. Reopen VoiceAmp and confirm the interface loads.
5. Start a muted microphone session, then stop it.
6. Reconnect the network only after the test.

## Device-change checks

Run these at low or muted output:

- Plug in a USB microphone while VoiceAmp is open; confirm it appears in the selector.
- Unplug the selected microphone during a muted session; confirm VoiceAmp stops safely.
- Plug in a USB speaker; confirm it appears where output routing is supported.
- Unplug the selected speaker; confirm VoiceAmp reports the change and does not jump to an unsafe gain.
- In a browser without explicit output selection, change the operating system output and confirm VoiceAmp follows the system output.

## Browser capability checks

For every browser, compare these three values independently:

- **Supported:** the browser advertises the constraint or capability.
- **Requested:** VoiceAmp included ON or OFF in `getUserMedia()`.
- **Reported:** the acquired track says enabled, disabled, or does not say.

Do not write “AEC working” based only on requested or reported state. Actual AEC effectiveness must be described from the room result.

## Test matrix

Create one row for every hardware and AEC combination tested.

| OS | Browser | Microphone used | Speaker used | Connection (wired/USB/Bluetooth) | Reported AEC state | Usable maximum before feedback | Perceived latency | Speech clarity | Feedback behaviour |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| macOS | Chrome |  |  |  |  |  |  |  |  |
| macOS | Safari |  |  |  |  |  |  |  |  |
| Windows | Chrome |  |  |  |  |  |  |  |  |
| Windows | Edge |  |  |  |  |  |  |  |  |

## Per-run record

### Environment

- Date/time:
- Room and approximate dimensions:
- Number of people in room:
- OS and version:
- Browser and version:
- VoiceAmp build/commit:

### Hardware and placement

- Microphone make/model:
- Microphone type: headset / lapel / built-in / other
- Microphone connection: USB / wireless USB / Bluetooth / analogue interface / other
- Speaker make/model:
- Speaker connection: wired / USB / Bluetooth / audio interface / other
- Speaker hardware gain position:
- Presenter-to-speaker distance:
- Microphone-to-mouth distance:
- Speaker in front of presenter: yes / no

### Browser report

- AEC supported:
- AEC requested:
- AEC reported:
- Noise suppression requested/reported:
- Automatic gain control requested/reported:
- Input sample rate:
- Channels:
- Track latency:
- AudioContext base latency:
- AudioContext output latency:
- Output selection supported:

Paste copied VoiceAmp diagnostics here:

```text

```

### Result

- VoiceAmp output level:
- Usable maximum before feedback:
- Perceived latency: imperceptible / slight / noticeable / unusable
- Speech clarity: excellent / good / fair / poor
- Audible echo or comb filtering:
- Feedback onset character:
- Feedback guard reduction observed:
- Automatic mute observed:
- Bluetooth warning shown, if applicable:
- Notes:

## Suggested AEC comparison sequence

1. AEC ON, noise suppression ON, automatic gain control ON.
2. Copy diagnostics and record the room result.
3. Mute output.
4. Switch only AEC to OFF; wait for reacquisition and verify the app returns to MUTED.
5. Confirm noise suppression, automatic gain control, VoiceAmp output level, devices, and placement are unchanged.
6. Repeat the same spoken passage and level progression.
7. Copy diagnostics and record the room result.
8. Stop the session before moving to another browser.

## Pass criteria for the proof of concept

A run is promising when normal speech is clear at a useful audience level, perceived latency is not distracting, and the system remains stable with a practical speaker/presenter placement. A run fails when delay is distracting, speech is substantially distorted, useful level cannot be reached before feedback, device routing is unreliable, or the browser’s reported processing state is too ambiguous for comparison.

## macOS wired-output latency experiment

Question: **What is the lowest latency achievable with mic → browser → wired speaker, and how much latency does each feature add?**

Run this first in Chrome on macOS, then Safari on the same Mac. Repeat on Windows Chrome/Edge with the same external microphone and speaker if available. Do not compare different hardware and attribute the difference only to a browser.

### Fixed conditions

- Use a wired/USB output, not Bluetooth. Disable unrelated audio enhancement/spatial audio in the OS/device if possible, and document those settings.
- Keep input, output, hardware volumes, VoiceAmp output percentage, presenter position, and speaker position identical. Select an explicit output where direct routing supports it; otherwise confirm the correct macOS system output.
- Keep the app visible; it mutes when the tab is hidden because its main-thread safety observer may be suspended.
- Use very low physical speaker volume. The raw/minimum graph has **no compressor/limiter**. A gain cap is not protection against acoustic feedback.
- Do not change sample rate manually. Record the browser-selected sample rate on every run; treat a rate/device change as a new test condition.
- Each capture, graph, or output-path change reacquires and returns to MUTED. Wait for settings to populate, confirm the path, then explicitly go live at the same chosen level.
- Rate a consistent spoken passage after the same short warm-up period (for example, 10 seconds). AGC/AEC can adapt over time, so note warm-up duration. Repeat each run at least three times and reverse the order in a second pass.

### Required A–F configurations

| Run | Configuration | Minimum mode | AEC | NS | AGC | High-pass | EQ | Compressor | Feedback / tonal | Output path |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | Direct, all processing disabled | On | Off | Off | Off | Bypassed | Bypassed | Bypassed | Off / Off | Direct Web Audio |
| B | Direct + AEC only | On | On | Off | Off | Bypassed | Bypassed | Bypassed | Off / Off | Direct Web Audio |
| C | Direct + AEC + NS | On | On | On | Off | Bypassed | Bypassed | Bypassed | Off / Off | Direct Web Audio |
| D | Direct + AEC + NS + AGC | On | On | On | On | Bypassed | Bypassed | Bypassed | Off / Off | Direct Web Audio |
| E | Full processing | Off | On | On | On | On | On | On | On / Off | Direct Web Audio |
| F | Same processing as E, older output path | Off | On | On | On | On | On | On | On / Off | MediaStream / HTMLMediaElement fallback |

1. Open **Advanced / Experimental** and choose **RAW / MINIMUM LATENCY** for A. Verify reported AEC/NS/AGC values rather than assuming the browser obeyed OFF.
2. Stay in Minimum Latency mode for B, C, and D, enabling only the named capture switches. The graph remains source → gain → destination.
3. Select **PROCESSED** for E. It restores prior settings, so explicitly confirm every switch against the table. Ensure **Media-element fallback** is OFF and Diagnostics says **Direct Web Audio**. If direct selection is unsupported, choose system output rather than an explicit fallback-routed device.
4. Turn on **Media-element fallback** for F without changing any other setting. Verify the exact fallback label in Diagnostics.
5. Copy diagnostics for every trial. If a requested OFF/ON feature is not reported accordingly, label that trial “request not verified”; do not treat it as a clean feature comparison.

E changes several stages at once. To isolate each Web Audio stage, also use processed mode with D’s capture settings and all DSP/detectors OFF. From this baseline, test high-pass alone, EQ alone, compressor alone, and feedback detector alone, returning to baseline between trials. Toggle the experimental tonal detector only in an additional named trial. A separate F0 with all processing OFF and fallback ON can isolate the media-element path against A.

### Record every trial

Subjective speech-delay scale: **0** imperceptible, **1** slight but comfortable, **2** noticeable, **3** distracting, **4** unusable. A subjective rating is not a millisecond measurement.

| Run / trial | OS / browser version | Input | Output / wired connection | Actual output path | Context sample rate | baseLatency | outputLatency | Track latency | Reported AEC / NS / AGC | Output % | Speech-delay rating (0–4) | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | | | | | | | | | | | | |
| B | | | | | | | | | | | | |
| C | | | | | | | | | | | | |
| D | | | | | | | | | | | | |
| E | | | | | | | | | | | | |
| F | | | | | | | | | | | | |

Write **Unknown** when a value is missing. Do not add baseLatency + outputLatency + whichever capture readings exist and call it total. For F, context outputLatency does not represent the HTMLMediaElement’s real speaker queue. Also record the acquired track sample rate if it differs from the context rate.

### Optional physical end-to-end measurement

VoiceAmp does not currently generate an acoustic probe or record microphone audio. For an actual timing result, use a separate common-clock two-channel audio instrument/recorder if available. This is optional external test equipment, not a new VoiceAmp recording feature.

1. Place a reference pickup (channel 1) immediately beside the VoiceAmp microphone. Put a second pickup (channel 2) close to the powered speaker. Both channels must share the same recording clock; separate phones or recordings are not a reliable time reference.
2. Make one gentle click near the VoiceAmp microphone, at low sound pressure. With VoiceAmp OFF, capture a baseline to identify direct acoustic bleed at the speaker pickup. Do not use a loud impulse.
3. With the chosen VoiceAmp configuration LIVE at low gain, repeat the click. Channel 1 marks acoustic arrival at the input microphone. Channel 2 should show the later amplified arrival. Use the baseline to distinguish amplified output from direct room sound; reject ambiguous, clipped, suppressed, or ringing trials.
4. Measure the sample difference between those onsets using the instrument’s sample rate. `elapsed_ms = sample_difference / measurement_sample_rate × 1000`.
5. Because the reference is adjacent to the VoiceAmp mic, click-to-input air travel is approximately common to both measurements. Subtract about **2.9 ms × speaker-to-channel-2 distance in metres** from the measured difference. Record the distance and co-location error; do not report more precision than the onset/distance uncertainty supports.
6. Repeat at least five times for each A–F configuration and report the median and range, with any rejected trials. Differences between matched runs can estimate stage contributions. Do not infer a precise per-feature delay from subjective ratings alone.

A browser-generated speaker → microphone chirp would instead measure an acoustic return loop (output + air + capture), and AEC/NS could suppress it. It must not automatically be called live mic-to-speaker latency unless the test includes/calibrates the live processing stages. An in-app version needs sample-clock detection, not requestAnimationFrame or JavaScript timer timestamps.

### Software regression checks

- Rapidly change a capture setting, then STOP while the permission prompt is pending. A late permission grant must be released without going LIVE.
- Switch between raw and processed repeatedly. Each change must return MUTED; there must be only one active AudioContext at a time.
- Bypass the compressor and confirm Diagnostics says “Bypassed completely”; re-enable it and confirm “In path (look-ahead)”.
- Confirm a direct session does not play through the hidden audio element and Minimum mode never constructs a media-stream destination (automated topology tests cover both).
- Re-test unplug/replug at low volume: losing either selected input or output stops VoiceAmp instead of switching speakers live.
- For an installed/offline copy, load the new build online, allow the service worker to update, then reload before testing. The new diagnostics must identify the output path.
