import type { DeviceGroups } from './types';

export function partitionDevices(devices: MediaDeviceInfo[]): DeviceGroups {
  return {
    inputs: devices.filter((device) => device.kind === 'audioinput'),
    outputs: devices.filter((device) => device.kind === 'audiooutput'),
  };
}

export function reconcileDeviceSelection(
  selectedId: string,
  devices: MediaDeviceInfo[],
): string {
  if (selectedId && devices.some((device) => device.deviceId === selectedId)) {
    return selectedId;
  }
  return devices[0]?.deviceId ?? '';
}

export function supportsOutputRouting(
  mediaElementPrototype: Record<string, unknown> | undefined,
): boolean {
  return typeof mediaElementPrototype?.setSinkId === 'function';
}

export function isLikelyBluetooth(label: string): boolean {
  return /bluetooth|airpods?|galaxy buds?|pixel buds?|\bbt\b/i.test(label);
}

export function deviceLabel(
  device: MediaDeviceInfo,
  kind: 'microphone' | 'speaker',
  index: number,
): string {
  return device.label || `${kind === 'microphone' ? 'Microphone' : 'Audio output'} ${index + 1}`;
}
