export type SessionStatus = 'OFF' | 'MUTED' | 'LIVE';

export interface CapturePreferences {
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

export interface ProcessingFeatureReport {
  key: keyof CapturePreferences;
  label: string;
  supported: boolean | 'unknown';
  requested: boolean;
  reported: boolean | 'unknown';
}

export interface DeviceGroups {
  inputs: MediaDeviceInfo[];
  outputs: MediaDeviceInfo[];
}

export interface TrackSnapshot {
  settings: Record<string, unknown>;
  capabilities: Record<string, unknown>;
  supportedConstraints: Record<string, boolean>;
}

export interface SessionMetrics {
  currentGain: number;
  peakInput: number;
  peakOutput: number;
  feedbackEvents: number;
}

export interface DiagnosticsSnapshot {
  generatedAt: Date;
  browser: {
    name: string;
    version: string;
    platform: string;
    secureContext: boolean;
  };
  input: {
    device: string;
    sampleRate: number | 'unknown';
    channels: number | 'unknown';
    latency: number | 'unknown';
  };
  processing: ProcessingFeatureReport[];
  trackSettings: Record<string, unknown>;
  graph: {
    minimumLatency: boolean;
    highPass: boolean;
    speechEq: boolean;
    compressor: boolean;
    feedbackDetector: boolean;
    tonalDetector: boolean;
  };
  output: {
    device: string;
    sinkSelection: boolean;
    contextSampleRate: number | 'unknown';
    baseLatency: number | 'unknown';
    outputLatency: number | 'unknown';
    path: import('./output-routing').OutputPath | 'Inactive';
    latencyHint: 'interactive';
    directSinkSelection: boolean;
    mediaElementSinkSelection: boolean;
  };
  session: SessionMetrics & { status: SessionStatus };
}
