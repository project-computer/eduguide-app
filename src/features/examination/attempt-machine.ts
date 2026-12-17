/**
 * Pure attempt state machine.
 *
 * The machine decides what the UI may do next; it never performs I/O. The hook
 * feeds it events and persists the resulting state, and the server remains the
 * authority for expiry and submission results.
 */

import type { AttemptResultStatus, OfflineAnsweringPolicy } from './types';

export type AttemptStateName =
  | 'NOT_STARTED'
  | 'INSTRUCTIONS'
  | 'IN_PROGRESS'
  | 'SUBMIT_CONFIRMATION'
  | 'SUBMITTED'
  | 'RESULTS'
  | 'RECOVERING'
  | 'CONNECTION_INTERRUPTED'
  | 'SUBMISSION_PENDING'
  | 'EXPIRED';

/** Why an attempt is over, when the server or the server timer ended it. */
export type AttemptEndReason = 'timer' | 'server' | null;

export type AttemptState = {
  name: AttemptStateName;
  endReason: AttemptEndReason;
};

export type AttemptContext = {
  offlineAnswering: OfflineAnsweringPolicy;
};

export type SubmitRejectionReason = 'expired' | 'invalid' | 'network' | 'conflict';

export type AttemptEvent =
  | { type: 'OPEN_INSTRUCTIONS' }
  | { type: 'START_ACCEPTED' }
  | { type: 'CONNECTION_LOST' }
  | { type: 'CONNECTION_RESTORED' }
  | { type: 'ANSWER_REQUESTED' }
  | { type: 'SUBMIT_REQUESTED' }
  | { type: 'SUBMIT_CANCELLED' }
  | { type: 'SUBMIT_CONFIRMED' }
  | { type: 'SUBMIT_ACCEPTED'; resultStatus: AttemptResultStatus }
  | { type: 'SUBMIT_REJECTED'; reason: SubmitRejectionReason }
  | { type: 'TIMER_EXPIRED' }
  | { type: 'SERVER_EXPIRED' }
  | { type: 'RECOVERY_STARTED' }
  | { type: 'RECOVERY_FOUND_ATTEMPT' }
  | { type: 'RECOVERY_FOUND_SUBMISSION' }
  | { type: 'RECOVERY_FOUND_RESULT' }
  | { type: 'RESULT_LOADED' };

export type AttemptRejection =
  | 'invalid-transition'
  | 'attempt-expired'
  | 'offline-answering-disabled'
  | 'submission-already-pending'
  | 'already-submitted';

export type AttemptTransition =
  | { ok: true; state: AttemptState }
  | { ok: false; state: AttemptState; reason: AttemptRejection };

export const createAttemptState = (name: AttemptStateName = 'NOT_STARTED'): AttemptState => ({
  name,
  endReason: null,
});

const accepted = (state: AttemptState): AttemptTransition => ({ ok: true, state });

const rejected = (state: AttemptState, reason: AttemptRejection): AttemptTransition => ({
  ok: false,
  state,
  reason,
});

const enter = (name: AttemptStateName, endReason: AttemptEndReason = null): AttemptTransition =>
  accepted({ name, endReason });

const remains = (state: AttemptState): AttemptTransition => accepted(state);

const terminal = (state: AttemptState, reason: AttemptRejection): AttemptTransition => {
  if (
    state.name === 'EXPIRED' ||
    state.name === 'SUBMITTED' ||
    state.name === 'RESULTS'
  ) {
    if (reason === 'invalid-transition') {
      return rejected(state, state.name === 'EXPIRED' ? 'attempt-expired' : 'already-submitted');
    }
    return rejected(state, reason);
  }
  return rejected(state, reason);
};

const resultStatusToState = (status: AttemptResultStatus): AttemptTransition => {
  switch (status) {
    case 'submitted':
    case 'pending_grading':
      return enter('SUBMITTED');
    case 'expired':
    case 'invalid':
      return enter('EXPIRED', 'server');
  }
};

/**
 * Applies one event. Rejections keep the current state untouched - the caller
 * shows the reason and never pretends the action succeeded.
 */
export const transition = (
  state: AttemptState,
  event: AttemptEvent,
  context: AttemptContext,
): AttemptTransition => {
  switch (event.type) {
    case 'TIMER_EXPIRED':
      if (state.name === 'SUBMISSION_PENDING') return remains(state);
      if (state.name === 'SUBMITTED' || state.name === 'RESULTS' || state.name === 'EXPIRED') {
        return remains(state);
      }
      if (state.name === 'NOT_STARTED') return rejected(state, 'invalid-transition');
      return enter('EXPIRED', 'timer');

    case 'SERVER_EXPIRED':
      if (state.name === 'SUBMITTED' || state.name === 'RESULTS') return remains(state);
      return enter('EXPIRED', 'server');

    case 'RESULT_LOADED':
      if (state.name === 'EXPIRED') return enter('RESULTS');
      if (state.name === 'SUBMITTED') return enter('RESULTS');
      if (state.name === 'RESULTS') return remains(state);
      return terminal(state, 'invalid-transition');

    case 'RECOVERY_STARTED':
      if (state.name === 'NOT_STARTED' || state.name === 'INSTRUCTIONS') {
        return enter('RECOVERING');
      }
      return terminal(state, 'invalid-transition');

    case 'RECOVERY_FOUND_ATTEMPT':
      if (state.name === 'RECOVERING') return enter('IN_PROGRESS');
      return terminal(state, 'invalid-transition');

    case 'RECOVERY_FOUND_SUBMISSION':
      if (state.name === 'RECOVERING') return enter('SUBMISSION_PENDING');
      return terminal(state, 'invalid-transition');

    case 'RECOVERY_FOUND_RESULT':
      if (state.name === 'RECOVERING') return enter('RESULTS');
      return terminal(state, 'invalid-transition');

    case 'OPEN_INSTRUCTIONS':
      if (state.name === 'NOT_STARTED') return enter('INSTRUCTIONS');
      return terminal(state, 'invalid-transition');

    case 'START_ACCEPTED':
      if (
        state.name === 'NOT_STARTED' ||
        state.name === 'INSTRUCTIONS' ||
        state.name === 'CONNECTION_INTERRUPTED'
      ) {
        return enter('IN_PROGRESS');
      }
      return terminal(state, 'invalid-transition');

    case 'CONNECTION_LOST':
      if (state.name === 'IN_PROGRESS' || state.name === 'INSTRUCTIONS' || state.name === 'SUBMIT_CONFIRMATION') {
        return enter('CONNECTION_INTERRUPTED');
      }
      if (
        state.name === 'CONNECTION_INTERRUPTED' ||
        state.name === 'SUBMISSION_PENDING' ||
        state.name === 'SUBMITTED' ||
        state.name === 'RESULTS'
      ) {
        return remains(state);
      }
      return terminal(state, 'invalid-transition');

    case 'CONNECTION_RESTORED':
      if (state.name === 'CONNECTION_INTERRUPTED') return enter('IN_PROGRESS');
      if (state.name === 'SUBMISSION_PENDING' || state.name === 'IN_PROGRESS') return remains(state);
      return terminal(state, 'invalid-transition');

    case 'ANSWER_REQUESTED':
      if (state.name === 'IN_PROGRESS') return remains(state);
      if (state.name === 'CONNECTION_INTERRUPTED') {
        if (context.offlineAnswering === 'allowed') return remains(state);
        return rejected(state, 'offline-answering-disabled');
      }
      if (state.name === 'EXPIRED') return rejected(state, 'attempt-expired');
      if (state.name === 'SUBMISSION_PENDING') return rejected(state, 'submission-already-pending');
      if (state.name === 'SUBMITTED' || state.name === 'RESULTS') {
        return rejected(state, 'already-submitted');
      }
      return rejected(state, 'invalid-transition');

    case 'SUBMIT_REQUESTED':
      if (state.name === 'IN_PROGRESS' || state.name === 'CONNECTION_INTERRUPTED') {
        return enter('SUBMIT_CONFIRMATION');
      }
      if (state.name === 'SUBMIT_CONFIRMATION') return remains(state);
      if (state.name === 'SUBMISSION_PENDING') return rejected(state, 'submission-already-pending');
      if (state.name === 'EXPIRED') return rejected(state, 'attempt-expired');
      if (state.name === 'SUBMITTED' || state.name === 'RESULTS') {
        return rejected(state, 'already-submitted');
      }
      return rejected(state, 'invalid-transition');

    case 'SUBMIT_CANCELLED':
      if (state.name === 'SUBMIT_CONFIRMATION') return enter('IN_PROGRESS');
      return terminal(state, 'invalid-transition');

    case 'SUBMIT_CONFIRMED':
      if (state.name === 'SUBMIT_CONFIRMATION') return enter('SUBMISSION_PENDING');
      return terminal(state, 'invalid-transition');

    case 'SUBMIT_ACCEPTED':
      if (state.name === 'SUBMISSION_PENDING') return resultStatusToState(event.resultStatus);
      return terminal(state, 'invalid-transition');

    case 'SUBMIT_REJECTED':
      if (state.name !== 'SUBMISSION_PENDING') return terminal(state, 'invalid-transition');
      switch (event.reason) {
        case 'expired':
        case 'invalid':
          return enter('EXPIRED', 'server');
        case 'network':
        case 'conflict':
          return remains(state);
      }
  }
};
