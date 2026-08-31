import { describe, expect, it } from 'vitest';
import { formatDiagnostics } from './diagnostics';

describe('diagnostics report', () => {
  it('formats a clean comparison-ready text report', () => {
    const report = formatDiagnostics({
      generatedAt: new Date('2026-08-30T12:00:00.000Z'),
      browser: { name: 'Google Chrome', version: '140', platform: 'macOS', secureContext: true },
      input: { device: 'USB Headset', sampleRate: 48000, channels: 1, latency: 0.01 },
      processing: [{ key: 'echoCancellation', label: 'Echo cancellation', supported: true, requested: true, reported: 'unknown' }],
      trackSettings: { echoCancellation: false, latency: 0.01 },
      graph: { minimumLatency: true, highPass: false, speechEq: false, compressor: false, feedbackDetector: false, tonalDetector: false },
      output: { device: 'USB Speaker', sinkSelection: true, contextSampleRate: 48000, baseLatency: 0.005, outputLatency: 'unknown', path: 'Direct Web Audio', latencyHint: 'interactive', directSinkSelection: true, mediaElementSinkSelection: true },
      session: { status: 'MUTED', currentGain: 0, peakInput: 0.45, peakOutput: 0, feedbackEvents: 0 },
    });

    expect(report).toContain('VoiceAmp Audio Diagnostics');
    expect(report).toContain('Echo cancellation: supported Yes; requested On; reported Unknown');
    expect(report).toContain('Feedback guard events: 0');
    expect(report).not.toContain('[object Object]');
    expect(report).toContain('Output path: Direct Web Audio');
    expect(report).toContain('Latency hint requested: interactive');
    expect(report).toContain('Compressor / limiter: Bypassed completely');
    expect(report).toContain('End-to-end microphone-to-speaker latency: Not measured');
    expect(report).toContain('AudioContext outputLatency: Unknown');
    expect(report).toContain('"echoCancellation": false');
    expect(report).not.toContain('0.015');
  });
});
