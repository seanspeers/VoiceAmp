import { describe, expect, it } from 'vitest';
import { INITIAL_SESSION_STATUS, transitionSession } from './state-machine';

describe('VoiceAmp session state', () => {
  it('always starts OFF', () => {
    expect(INITIAL_SESSION_STATUS).toBe('OFF');
  });

  it('cannot become LIVE before a muted session exists', () => {
    expect(transitionSession('OFF', { type: 'GO_LIVE' })).toBe('OFF');
  });

  it('follows OFF → MUTED → LIVE → MUTED → OFF', () => {
    let state = transitionSession('OFF', { type: 'STARTED_MUTED' });
    expect(state).toBe('MUTED');
    state = transitionSession(state, { type: 'GO_LIVE' });
    expect(state).toBe('LIVE');
    state = transitionSession(state, { type: 'MUTE' });
    expect(state).toBe('MUTED');
    state = transitionSession(state, { type: 'STOP' });
    expect(state).toBe('OFF');
  });

  it('feedback muting never starts a stopped session', () => {
    expect(transitionSession('LIVE', { type: 'FEEDBACK_MUTE' })).toBe('MUTED');
    expect(transitionSession('OFF', { type: 'FEEDBACK_MUTE' })).toBe('OFF');
  });
});
