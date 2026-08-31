export type FeedbackAction =
  | { type: 'NONE' }
  | { type: 'REDUCE'; reason: 'CLIPPING' | 'TONAL' }
  | { type: 'MUTE'; reason: 'EXTREME' };

export interface FeedbackSample {
  now: number;
  peakInput: number;
  peakOutput: number;
  tonalScore?: number;
  tonalEnabled?: boolean;
}

export interface FeedbackGuardOptions {
  nearClipThreshold?: number;
  extremeThreshold?: number;
  reduceAfterMs?: number;
  muteAfterMs?: number;
  tonalAfterMs?: number;
  cooldownMs?: number;
}

export class FeedbackGuard {
  private highSince: number | null = null;
  private extremeSince: number | null = null;
  private tonalSince: number | null = null;
  private lastReductionAt = -Infinity;
  private reducedDuringIncident = false;
  private readonly options: Required<FeedbackGuardOptions>;

  constructor(options: FeedbackGuardOptions = {}) {
    this.options = {
      nearClipThreshold: options.nearClipThreshold ?? 0.92,
      extremeThreshold: options.extremeThreshold ?? 0.985,
      reduceAfterMs: options.reduceAfterMs ?? 320,
      muteAfterMs: options.muteAfterMs ?? 900,
      tonalAfterMs: options.tonalAfterMs ?? 500,
      cooldownMs: options.cooldownMs ?? 2500,
    };
  }

  process(sample: FeedbackSample): FeedbackAction {
    const peak = Math.max(sample.peakInput, sample.peakOutput);
    const isHigh = peak >= this.options.nearClipThreshold;
    const isExtreme = peak >= this.options.extremeThreshold;
    const isTonal =
      sample.tonalEnabled === true &&
      (sample.tonalScore ?? 0) >= 0.72 &&
      peak >= 0.28;

    this.highSince = isHigh ? (this.highSince ?? sample.now) : null;
    this.extremeSince = isExtreme ? (this.extremeSince ?? sample.now) : null;
    this.tonalSince = isTonal ? (this.tonalSince ?? sample.now) : null;

    if (!isHigh && !isExtreme && !isTonal) {
      this.reducedDuringIncident = false;
    }

    if (
      this.extremeSince !== null &&
      sample.now - this.extremeSince >= this.options.muteAfterMs
    ) {
      this.resetIncident();
      return { type: 'MUTE', reason: 'EXTREME' };
    }

    const clippingReady =
      this.highSince !== null &&
      sample.now - this.highSince >= this.options.reduceAfterMs;
    const tonalReady =
      this.tonalSince !== null &&
      sample.now - this.tonalSince >= this.options.tonalAfterMs;
    const cooldownReady = sample.now - this.lastReductionAt >= this.options.cooldownMs;

    if ((clippingReady || tonalReady) && cooldownReady && !this.reducedDuringIncident) {
      this.lastReductionAt = sample.now;
      this.reducedDuringIncident = true;
      return { type: 'REDUCE', reason: tonalReady ? 'TONAL' : 'CLIPPING' };
    }

    return { type: 'NONE' };
  }

  reset(): void {
    this.highSince = null;
    this.extremeSince = null;
    this.tonalSince = null;
    this.reducedDuringIncident = false;
    this.lastReductionAt = -Infinity;
  }

  private resetIncident(): void {
    this.highSince = null;
    this.extremeSince = null;
    this.tonalSince = null;
    this.reducedDuringIncident = false;
  }
}
