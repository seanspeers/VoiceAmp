export type OutputPath = 'Direct Web Audio' | 'MediaStream / HTMLMediaElement fallback';
export type OutputPreference = 'auto' | 'media-element';

export interface OutputRoutingSupport {
  direct: boolean;
  mediaElement: boolean;
}

export function selectOutputPath(
  minimumLatency: boolean,
  preference: OutputPreference,
  deviceId: string,
  support: OutputRoutingSupport,
): OutputPath {
  // A minimal graph never silently acquires an extra media-element buffer.
  if (minimumLatency) return 'Direct Web Audio';
  if (preference === 'media-element') return 'MediaStream / HTMLMediaElement fallback';
  if (!support.direct && support.mediaElement && deviceId && deviceId !== 'default') {
    return 'MediaStream / HTMLMediaElement fallback';
  }
  // Safari can still use direct Web Audio with its system output.
  return 'Direct Web Audio';
}

export function canSelectOutput(
  minimumLatency: boolean,
  preference: OutputPreference,
  support: OutputRoutingSupport,
): boolean {
  if (minimumLatency) return support.direct;
  return preference === 'media-element' ? support.mediaElement : support.direct || support.mediaElement;
}
