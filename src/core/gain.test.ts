import { describe, expect, it } from 'vitest';
import { clampGain, clampLevelPercent, DEFAULT_LEVEL_PERCENT, levelPercentToGain, MAX_SAFE_GAIN } from './gain';

describe('gain safety', () => {
  it('uses a conservative startup level', () => {
    expect(DEFAULT_LEVEL_PERCENT).toBeLessThanOrEqual(15);
  });

  it('clamps the public level to 0–100 percent', () => {
    expect(clampLevelPercent(-10)).toBe(0);
    expect(clampLevelPercent(140)).toBe(100);
  });

  it('never produces gain above the hard digital limit', () => {
    expect(levelPercentToGain(500)).toBe(MAX_SAFE_GAIN);
    expect(clampGain(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampGain(50)).toBe(MAX_SAFE_GAIN);
  });
});
