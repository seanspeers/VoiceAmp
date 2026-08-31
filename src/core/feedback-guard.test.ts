import { describe, expect, it } from 'vitest';
import { FeedbackGuard } from './feedback-guard';

describe('feedback guard', () => {
  it('ignores ordinary speech peaks', () => {
    const guard = new FeedbackGuard({ reduceAfterMs: 100 });
    expect(guard.process({ now: 0, peakInput: 0.4, peakOutput: 0.5 })).toEqual({ type: 'NONE' });
    expect(guard.process({ now: 500, peakInput: 0.5, peakOutput: 0.55 })).toEqual({ type: 'NONE' });
  });

  it('reduces after sustained near-clipping levels', () => {
    const guard = new FeedbackGuard({ reduceAfterMs: 200, cooldownMs: 0 });
    expect(guard.process({ now: 0, peakInput: 0.94, peakOutput: 0.93 })).toEqual({ type: 'NONE' });
    expect(guard.process({ now: 220, peakInput: 0.95, peakOutput: 0.94 })).toEqual({ type: 'REDUCE', reason: 'CLIPPING' });
  });

  it('mutes if extreme levels continue', () => {
    const guard = new FeedbackGuard({ reduceAfterMs: 100, muteAfterMs: 450, cooldownMs: 0 });
    guard.process({ now: 0, peakInput: 0.99, peakOutput: 0.99 });
    guard.process({ now: 120, peakInput: 0.99, peakOutput: 0.99 });
    expect(guard.process({ now: 470, peakInput: 0.99, peakOutput: 0.99 })).toEqual({ type: 'MUTE', reason: 'EXTREME' });
  });

  it('keeps tonal detection opt-in', () => {
    const guard = new FeedbackGuard({ tonalAfterMs: 200, cooldownMs: 0 });
    guard.process({ now: 0, peakInput: 0.35, peakOutput: 0.4, tonalScore: 0.9, tonalEnabled: false });
    expect(guard.process({ now: 300, peakInput: 0.35, peakOutput: 0.4, tonalScore: 0.9, tonalEnabled: false })).toEqual({ type: 'NONE' });
    guard.reset();
    guard.process({ now: 0, peakInput: 0.35, peakOutput: 0.4, tonalScore: 0.9, tonalEnabled: true });
    expect(guard.process({ now: 220, peakInput: 0.35, peakOutput: 0.4, tonalScore: 0.9, tonalEnabled: true })).toEqual({ type: 'REDUCE', reason: 'TONAL' });
  });
});
