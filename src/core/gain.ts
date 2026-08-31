export const MAX_SAFE_GAIN = 1;
export const DEFAULT_LEVEL_PERCENT = 12;
export const TEST_LEVEL_PERCENT = 8;

export function clampLevelPercent(value: number): number {
  return Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
}

export function levelPercentToGain(value: number): number {
  return (clampLevelPercent(value) / 100) * MAX_SAFE_GAIN;
}

export function clampGain(value: number): number {
  return Math.min(MAX_SAFE_GAIN, Math.max(0, Number.isFinite(value) ? value : 0));
}
