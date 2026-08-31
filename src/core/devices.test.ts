import { describe, expect, it } from 'vitest';
import { isLikelyBluetooth, partitionDevices, reconcileDeviceSelection, supportsOutputRouting } from './devices';
import { VoiceAmpEngine } from './audio-engine';

function device(kind: MediaDeviceKind, deviceId: string, label = ''): MediaDeviceInfo {
  return { kind, deviceId, label, groupId: '', toJSON: () => ({}) } as MediaDeviceInfo;
}

describe('device handling', () => {
  it('partitions current input and output devices', () => {
    const groups = partitionDevices([
      device('audioinput', 'mic'),
      device('audiooutput', 'speaker'),
      device('videoinput', 'camera'),
    ]);
    expect(groups.inputs.map((item) => item.deviceId)).toEqual(['mic']);
    expect(groups.outputs.map((item) => item.deviceId)).toEqual(['speaker']);
  });

  it('falls back safely after the selected device is unplugged', () => {
    const remaining = [device('audioinput', 'fallback')];
    expect(reconcileDeviceSelection('unplugged', remaining)).toBe('fallback');
    expect(reconcileDeviceSelection('unplugged', [])).toBe('');
  });

  it('detects unsupported setSinkId without throwing', () => {
    expect(supportsOutputRouting({})).toBe(false);
    expect(supportsOutputRouting({ setSinkId: async () => undefined })).toBe(true);
  });

  it('leaves routing to the system when setSinkId is absent', async () => {
    const audioElement = { autoplay: false, controls: false, muted: false } as HTMLAudioElement;
    const engine = new VoiceAmpEngine(audioElement);
    await expect(engine.routeOutput('speaker-id')).resolves.toBeUndefined();
  });

  it('recognizes common Bluetooth output labels', () => {
    expect(isLikelyBluetooth('Sean’s AirPods Pro')).toBe(true);
    expect(isLikelyBluetooth('USB Audio DAC')).toBe(false);
  });
});
