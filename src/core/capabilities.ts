import type {
  CapturePreferences,
  ProcessingFeatureReport,
  TrackSnapshot,
} from './types';

const LABELS: Record<keyof CapturePreferences, string> = {
  echoCancellation: 'Echo cancellation',
  noiseSuppression: 'Noise suppression',
  autoGainControl: 'Automatic gain control',
};

function isCapabilityPresent(
  capabilities: Record<string, unknown>,
  key: keyof CapturePreferences,
): boolean {
  const value = capabilities[key];
  if (Array.isArray(value)) return value.length > 0;
  return typeof value === 'boolean' || value instanceof Boolean;
}

export function interpretProcessingFeatures(
  snapshot: TrackSnapshot,
  requested: CapturePreferences,
): ProcessingFeatureReport[] {
  return (Object.keys(LABELS) as (keyof CapturePreferences)[]).map((key) => {
    const constraintSupport = snapshot.supportedConstraints[key];
    const supported =
      constraintSupport === true || isCapabilityPresent(snapshot.capabilities, key)
        ? true
        : constraintSupport === false
          ? false
          : 'unknown';
    const setting = snapshot.settings[key];

    return {
      key,
      label: LABELS[key],
      supported,
      requested: requested[key],
      reported: typeof setting === 'boolean' ? setting : 'unknown',
    };
  });
}

export function makeEmptyTrackSnapshot(): TrackSnapshot {
  const supported =
    typeof navigator !== 'undefined' && navigator.mediaDevices
      ? navigator.mediaDevices.getSupportedConstraints()
      : {};
  return {
    settings: {},
    capabilities: {},
    supportedConstraints: supported as Record<string, boolean>,
  };
}

export function snapshotTrack(track: MediaStreamTrack): TrackSnapshot {
  let capabilities: MediaTrackCapabilities | Record<string, never> = {};
  try {
    capabilities = track.getCapabilities?.() ?? {};
  } catch {
    capabilities = {};
  }
  return {
    settings: track.getSettings() as Record<string, unknown>,
    capabilities: capabilities as Record<string, unknown>,
    supportedConstraints: navigator.mediaDevices.getSupportedConstraints() as Record<
      string,
      boolean
    >,
  };
}

export function reportWord(value: boolean | 'unknown'): string {
  return value === 'unknown' ? 'Unknown' : value ? 'Yes' : 'No';
}

export function reportedWord(value: boolean | 'unknown'): string {
  return value === 'unknown' ? 'Unknown' : value ? 'Enabled' : 'Disabled';
}
