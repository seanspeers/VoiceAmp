import type { SessionStatus } from './types';

export type SessionEvent =
  | { type: 'STARTED_MUTED' }
  | { type: 'GO_LIVE' }
  | { type: 'MUTE' }
  | { type: 'FEEDBACK_MUTE' }
  | { type: 'STOP' };

export const INITIAL_SESSION_STATUS: SessionStatus = 'OFF';

export function transitionSession(
  status: SessionStatus,
  event: SessionEvent,
): SessionStatus {
  switch (event.type) {
    case 'STARTED_MUTED':
      return 'MUTED';
    case 'GO_LIVE':
      return status === 'MUTED' ? 'LIVE' : status;
    case 'MUTE':
    case 'FEEDBACK_MUTE':
      return status === 'OFF' ? 'OFF' : 'MUTED';
    case 'STOP':
      return 'OFF';
  }
}
