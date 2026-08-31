import { describe, expect, it } from 'vitest';
import { interpretProcessingFeatures } from './capabilities';

describe('browser capability interpretation', () => {
  it('keeps supported, requested, and reported values distinct', () => {
    const reports = interpretProcessingFeatures(
      {
        supportedConstraints: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
        capabilities: { echoCancellation: [true, false] },
        settings: { echoCancellation: false, noiseSuppression: true },
      },
      { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
    );

    expect(reports[0]).toMatchObject({ supported: true, requested: true, reported: false });
    expect(reports[1]).toMatchObject({ supported: true, requested: false, reported: true });
    expect(reports[2]).toMatchObject({ supported: false, requested: true, reported: 'unknown' });
  });
});
