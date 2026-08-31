import type { DiagnosticsSnapshot } from './types';
import { reportedWord, reportWord } from './capabilities';

export function detectBrowser(
  userAgent: string,
  userAgentDataPlatform?: string,
): { name: string; version: string; platform: string } {
  const edge = userAgent.match(/Edg\/([\d.]+)/);
  const chrome = userAgent.match(/Chrome\/([\d.]+)/);
  const safari = userAgent.match(/Version\/([\d.]+).*Safari/);
  const firefox = userAgent.match(/Firefox\/([\d.]+)/);

  if (edge) return { name: 'Microsoft Edge', version: edge[1], platform: userAgentDataPlatform || platformFromUA(userAgent) };
  if (chrome) return { name: 'Google Chrome', version: chrome[1], platform: userAgentDataPlatform || platformFromUA(userAgent) };
  if (safari) return { name: 'Safari', version: safari[1], platform: userAgentDataPlatform || platformFromUA(userAgent) };
  if (firefox) return { name: 'Firefox', version: firefox[1], platform: userAgentDataPlatform || platformFromUA(userAgent) };
  return { name: 'Unknown browser', version: 'Unknown', platform: userAgentDataPlatform || platformFromUA(userAgent) };
}

function platformFromUA(userAgent: string): string {
  if (/Windows/i.test(userAgent)) return 'Windows';
  if (/Macintosh|Mac OS X/i.test(userAgent)) return 'macOS';
  if (/Android/i.test(userAgent)) return 'Android';
  if (/iPhone|iPad/i.test(userAgent)) return 'iOS/iPadOS';
  return 'Unknown';
}

function numberOrUnknown(value: number | 'unknown', suffix = ''): string {
  return value === 'unknown' ? 'Unknown' : `${value}${suffix}`;
}

export function formatDiagnostics(snapshot: DiagnosticsSnapshot): string {
  const lines = [
    'VoiceAmp Audio Diagnostics',
    `Generated: ${snapshot.generatedAt.toISOString()}`,
    '',
    '[Browser]',
    `Browser: ${snapshot.browser.name} ${snapshot.browser.version}`,
    `Platform: ${snapshot.browser.platform}`,
    `Secure context: ${snapshot.browser.secureContext ? 'Yes' : 'No'}`,
    '',
    '[Capture]',
    `Device: ${snapshot.input.device}`,
    `Sample rate: ${numberOrUnknown(snapshot.input.sampleRate, ' Hz')}`,
    `Channels: ${numberOrUnknown(snapshot.input.channels)}`,
    `MediaStreamTrack latency setting: ${numberOrUnknown(snapshot.input.latency, ' s')}`,
    '',
    '[Processing]',
    ...snapshot.processing.map(
      (feature) =>
        `${feature.label}: supported ${reportWord(feature.supported)}; requested ${feature.requested ? 'On' : 'Off'}; reported ${reportedWord(feature.reported)}`,
    ),
    `Minimum Latency graph: ${snapshot.graph.minimumLatency ? 'On' : 'Off'}`,
    `High-pass: ${snapshot.graph.highPass ? 'On' : 'Bypassed'}`,
    `Speech EQ: ${snapshot.graph.speechEq ? 'On' : 'Bypassed'}`,
    `Compressor / limiter: ${snapshot.graph.compressor ? 'In path (look-ahead)' : 'Bypassed completely'}`,
    `Feedback detector: ${snapshot.graph.feedbackDetector ? 'On' : 'Off'}`,
    `Experimental tonal detector: ${snapshot.graph.tonalDetector ? 'On' : 'Off'}`,
    '',
    '[Web Audio]',
    `Latency hint requested: ${snapshot.output.latencyHint}`,
    `AudioContext sample rate: ${numberOrUnknown(snapshot.output.contextSampleRate, ' Hz')}`,
    `AudioContext baseLatency: ${numberOrUnknown(snapshot.output.baseLatency, ' s')}`,
    '',
    '[Output]',
    `Output path: ${snapshot.output.path}`,
    `Device: ${snapshot.output.device}`,
    `Output selection supported: ${snapshot.output.sinkSelection ? 'Yes' : 'No'}`,
    `AudioContext.setSinkId supported: ${snapshot.output.directSinkSelection ? 'Yes' : 'No'}`,
    `HTMLMediaElement.setSinkId supported: ${snapshot.output.mediaElementSinkSelection ? 'Yes' : 'No'}`,
    `AudioContext outputLatency: ${numberOrUnknown(snapshot.output.outputLatency, ' s')}`,
    ...(snapshot.output.path === 'MediaStream / HTMLMediaElement fallback'
      ? ['Media-element buffering: Unknown. Context outputLatency does not describe this speaker path.'] : []),
    'End-to-end microphone-to-speaker latency: Not measured. These API values are not a total.',
    'Capture processing, internal DSP, drivers, and hardware may add unreported delay.',
    '',
    '[MediaStreamTrack.getSettings() — last acquisition / change]',
    JSON.stringify(snapshot.trackSettings, null, 2),
    '',
    '[Session]',
    `Status: ${snapshot.session.status}`,
    `Current gain: ${snapshot.session.currentGain.toFixed(3)}`,
    `Peak input: ${snapshot.session.peakInput.toFixed(3)}`,
    `Peak output: ${snapshot.session.peakOutput.toFixed(3)}`,
    `Feedback guard events: ${snapshot.session.feedbackEvents}`,
  ];
  return lines.join('\n');
}
