# Focused low-latency audit

## Findings in the original implementation

1. Every live session used `MediaStreamAudioDestinationNode → MediaStream → HTMLAudioElement`, even where direct Web Audio output routing was available. That crossing can introduce buffering not reported by the displayed context values. The amount on this Mac has **not** been measured.
2. `DynamicsCompressorNode` was always in the live path. The Web Audio specification defines fixed look-ahead using a 0.006-second delay; changing its attack setting does not remove that look-ahead. [Web Audio compressor processing](https://www.w3.org/TR/webaudio-1.1/#DynamicsCompressorNode)
3. “Disabled” high-pass filtering actually changed its cutoff to 10 Hz, and the EQ node remained instantiated at 0 dB. Both now have true bypasses.
4. Input and output analysers were serial nodes. Their FFT window is not equivalent to an audio delay line, so this audit does not claim that moving them saves a particular number of milliseconds. They are now parallel observation branches to keep the live graph minimal.
5. The console added whichever capture/base/output readings happened to be available, dropping missing terms. That partial sum did not measure complete microphone-to-speaker delay and omitted media-element buffering and internal DSP delay.
6. Context construction already requested `latencyHint: "interactive"` and did not force a sample rate. Those choices are retained.

## Implemented paths

Default, enabled stages only:

```text
mic → [high-pass] → [speech EQ] → gain → [compressor] → AudioContext.destination
```

Minimum graph:

```text
mic → gain → AudioContext.destination
```

Compatibility / explicit comparison only:

```text
mic → enabled processing → MediaStreamAudioDestinationNode → HTMLAudioElement
```

Direct sink selection uses the feature-detected `AudioContext.setSinkId()` API. If unavailable, direct system output remains viable; an explicit nondefault device can use the media-element fallback where that API exists. Minimum mode refuses that fallback and uses direct system output if necessary. The fallback switch is also available for experiment F. [Chrome’s direct output routing documentation](https://developer.chrome.com/blog/audiocontext-setsinkid)

The selected route and actual output device/system fallback are shown separately from API support. A failed direct sink request stops safely; it does not silently add a different buffering path.

## Processing and performance

- Only one AudioContext can be active: the previous context is closed before a new one is created, including rapid restart/STOP races.
- All starts/reacquisitions are muted. Pending permission or playback results cannot undo STOP.
- No arbitrary sample-rate or channel-count request, stream clone, channel splitter/merger, ScriptProcessorNode, or custom real-time DSP callback is introduced.
- Capture `latency: { ideal: 0 }` is a best-effort preference only when the browser advertises it. It is not a promised zero-latency capture path.
- Level sampling is throttled to approximately 30 Hz, UI updates to 10 Hz, and optional FFT reads to 5 Hz, independently of the audio render graph. No React work occurs in an audio callback. The tab mutes when hidden because its observer can then be throttled/suspended.
- Disabling a stage physically removes it from the graph. Browser capture settings are re-requested and `getSettings()` is refreshed on each acquisition; detector-only changes refresh it in place.
- Raw/minimum entry requests capture processing OFF and disables the detector. Individual capture processing can then be added while retaining the minimal Web Audio graph. Processed restores the prior capture/detector choices without changing the output gain.

## Interpreting reported latency

Capture `MediaStreamTrack.getSettings().latency`, Web Audio `baseLatency`, and `outputLatency` are shown separately. They are estimates/reports, not an acoustic measurement. `baseLatency` describes the context destination-to-audio-subsystem processing interval, not all nodes upstream. `outputLatency` describes the context’s output device interval. Neither exposes all capture, driver, processing, or media-element buffers. No sum is presented as an end-to-end value. [Web Audio latency definitions](https://www.w3.org/TR/webaudio-1.1/#dom-audiocontext-baselatency), [capture constraints/settings](https://www.w3.org/TR/mediacapture-streams/)

## Why no new peak-limiter worklet or acoustic number

The compressor can now be removed entirely. A zero-look-ahead worklet could clamp individual samples, but would not guarantee acoustic safety or reconstruct inter-sample peaks. There is no hardware measurement demonstrating a worthwhile benefit over the minimal graph, so no additional limiter was added.

An in-app acoustic chirp test was assessed but deferred. UI-timer onset detection would be too coarse for this task. A credible version needs sample-clock AudioWorklet timing, calibrated probe/detection delay, false-positive rejection, cancellation, and verification under AEC/NS (which may suppress the probe). A speaker-to-mic probe also measures output + air + capture, not automatically the complete live mic-processing chain. No automated chirp is played, and no end-to-end number is fabricated.

The optional physical measurement protocol in TESTING.md provides a way to measure the real path with a common-clock external instrument. Air travel is about 2.9 ms per metre and must be accounted for.

## Verification and remaining uncertainty

Automated tests inspect the actual node connections with mocked browser APIs, verify bypasses/direct routing, and exercise cancellation and single-context sequencing. They cannot establish a Mac’s acoustic latency or AEC effectiveness. No real-room timing, perceptual improvement, or browser/hardware latency floor is claimed by this audit. Run the A–F macOS experiment to determine the attainable floor and each processing stage’s effect.
