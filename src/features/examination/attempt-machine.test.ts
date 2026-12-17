import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createAttemptState,
  transition,
  type AttemptContext,
  type AttemptEvent,
  type AttemptState,
  type AttemptStateName,
} from './attempt-machine';

const ONLINE: AttemptContext = { offlineAnswering: 'forbidden' };
const OFFLINE_ALLOWED: AttemptContext = { offlineAnswering: 'allowed' };

const state = (name: AttemptStateName): AttemptState => createAttemptState(name);

const run = (
  from: AttemptStateName,
  event: AttemptEvent,
  context: AttemptContext = ONLINE,
) => transition(state(from), event, context);

const assertAccepted = (
  from: AttemptStateName,
  event: AttemptEvent,
  expected: AttemptStateName,
  context: AttemptContext = ONLINE,
): void => {
  const outcome = run(from, event, context);
  assert.equal(outcome.ok, true, `${from} + ${event.type} should be accepted`);
  assert.equal(outcome.state.name, expected, `${from} + ${event.type}`);
};

const assertRejected = (
  from: AttemptStateName,
  event: AttemptEvent,
  reason: string,
  context: AttemptContext = ONLINE,
): void => {
  const before = state(from);
  const outcome = transition(before, event, context);
  assert.equal(outcome.ok, false, `${from} + ${event.type} should be rejected`);
  if (!outcome.ok) assert.equal(outcome.reason, reason);
  assert.deepEqual(outcome.state, before, 'a rejected event must not change the state');
};

describe('attempt state machine - accepted transitions', () => {
  it('moves from not started into instructions or recovery', () => {
    assertAccepted('NOT_STARTED', { type: 'OPEN_INSTRUCTIONS' }, 'INSTRUCTIONS');
    assertAccepted('NOT_STARTED', { type: 'RECOVERY_STARTED' }, 'RECOVERING');
    assertAccepted('NOT_STARTED', { type: 'START_ACCEPTED' }, 'IN_PROGRESS');
  });

  it('starts an attempt from instructions', () => {
    assertAccepted('INSTRUCTIONS', { type: 'START_ACCEPTED' }, 'IN_PROGRESS');
  });

  it('recovers an attempt, a pending submission or a finished result', () => {
    assertAccepted('RECOVERING', { type: 'RECOVERY_FOUND_ATTEMPT' }, 'IN_PROGRESS');
    assertAccepted('RECOVERING', { type: 'RECOVERY_FOUND_SUBMISSION' }, 'SUBMISSION_PENDING');
    assertAccepted('RECOVERING', { type: 'RECOVERY_FOUND_RESULT' }, 'RESULTS');
  });

  it('tracks connectivity while in progress', () => {
    assertAccepted('IN_PROGRESS', { type: 'CONNECTION_LOST' }, 'CONNECTION_INTERRUPTED');
    assertAccepted('CONNECTION_INTERRUPTED', { type: 'CONNECTION_RESTORED' }, 'IN_PROGRESS');
    assertAccepted('INSTRUCTIONS', { type: 'CONNECTION_LOST' }, 'CONNECTION_INTERRUPTED');
    assertAccepted('SUBMIT_CONFIRMATION', { type: 'CONNECTION_LOST' }, 'CONNECTION_INTERRUPTED');
  });

  it('accepts answers while online or while offline when the policy allows it', () => {
    assertAccepted('IN_PROGRESS', { type: 'ANSWER_REQUESTED' }, 'IN_PROGRESS');
    assertAccepted(
      'CONNECTION_INTERRUPTED',
      { type: 'ANSWER_REQUESTED' },
      'CONNECTION_INTERRUPTED',
      OFFLINE_ALLOWED,
    );
  });

  it('walks the submit flow and returns to editing on cancel', () => {
    assertAccepted('IN_PROGRESS', { type: 'SUBMIT_REQUESTED' }, 'SUBMIT_CONFIRMATION');
    assertAccepted('CONNECTION_INTERRUPTED', { type: 'SUBMIT_REQUESTED' }, 'SUBMIT_CONFIRMATION');
    assertAccepted('SUBMIT_CONFIRMATION', { type: 'SUBMIT_CANCELLED' }, 'IN_PROGRESS');
    assertAccepted('SUBMIT_CONFIRMATION', { type: 'SUBMIT_CONFIRMED' }, 'SUBMISSION_PENDING');
  });

  it('resolves a submission into its authoritative result', () => {
    assertAccepted(
      'SUBMISSION_PENDING',
      { type: 'SUBMIT_ACCEPTED', resultStatus: 'submitted' },
      'SUBMITTED',
    );
    assertAccepted(
      'SUBMISSION_PENDING',
      { type: 'SUBMIT_ACCEPTED', resultStatus: 'pending_grading' },
      'SUBMITTED',
    );

    const expired = run('SUBMISSION_PENDING', {
      type: 'SUBMIT_ACCEPTED',
      resultStatus: 'expired',
    });
    assert.equal(expired.ok, true);
    assert.equal(expired.state.name, 'EXPIRED');
    assert.equal(expired.state.endReason, 'server');

    const invalid = run('SUBMISSION_PENDING', {
      type: 'SUBMIT_ACCEPTED',
      resultStatus: 'invalid',
    });
    assert.equal(invalid.state.endReason, 'server');
  });

  it('keeps a submission pending on a network rejection and ends it on an expired one', () => {
    assertAccepted(
      'SUBMISSION_PENDING',
      { type: 'SUBMIT_REJECTED', reason: 'network' },
      'SUBMISSION_PENDING',
    );
    assertAccepted(
      'SUBMISSION_PENDING',
      { type: 'SUBMIT_REJECTED', reason: 'conflict' },
      'SUBMISSION_PENDING',
    );
    const expired = run('SUBMISSION_PENDING', { type: 'SUBMIT_REJECTED', reason: 'expired' });
    assert.equal(expired.state.name, 'EXPIRED');
    assert.equal(expired.state.endReason, 'server');
  });

  it('loads the result after submission or expiry', () => {
    assertAccepted('SUBMITTED', { type: 'RESULT_LOADED' }, 'RESULTS');
    assertAccepted('EXPIRED', { type: 'RESULT_LOADED' }, 'RESULTS');
    assertAccepted('RESULTS', { type: 'RESULT_LOADED' }, 'RESULTS');
  });

  it('expires on the timer except while a submission is already pending', () => {
    const inProgress = run('IN_PROGRESS', { type: 'TIMER_EXPIRED' });
    assert.equal(inProgress.state.name, 'EXPIRED');
    assert.equal(inProgress.state.endReason, 'timer');

    assertAccepted(
      'SUBMISSION_PENDING',
      { type: 'TIMER_EXPIRED' },
      'SUBMISSION_PENDING',
    );
    assertAccepted('SUBMITTED', { type: 'TIMER_EXPIRED' }, 'SUBMITTED');
    assertAccepted('EXPIRED', { type: 'TIMER_EXPIRED' }, 'EXPIRED');
  });

  it('accepts the server expiry from any live state', () => {
    for (const from of ['IN_PROGRESS', 'CONNECTION_INTERRUPTED', 'SUBMIT_CONFIRMATION'] as const) {
      const outcome = run(from, { type: 'SERVER_EXPIRED' });
      assert.equal(outcome.state.name, 'EXPIRED', from);
      assert.equal(outcome.state.endReason, 'server');
    }
  });
});

describe('attempt state machine - forbidden transitions', () => {
  it('refuses to submit twice', () => {
    assertRejected('SUBMITTED', { type: 'SUBMIT_REQUESTED' }, 'already-submitted');
    assertRejected(
      'SUBMISSION_PENDING',
      { type: 'SUBMIT_REQUESTED' },
      'submission-already-pending',
    );
    assertRejected('SUBMISSION_PENDING', { type: 'SUBMIT_CONFIRMED' }, 'invalid-transition');
    assertRejected(
      'SUBMITTED',
      { type: 'SUBMIT_ACCEPTED', resultStatus: 'submitted' },
      'already-submitted',
    );
  });

  it('refuses answers after expiry', () => {
    assertRejected('EXPIRED', { type: 'ANSWER_REQUESTED' }, 'attempt-expired');
    assertRejected('EXPIRED', { type: 'SUBMIT_REQUESTED' }, 'attempt-expired');
    assertRejected('EXPIRED', { type: 'SUBMIT_CONFIRMED' }, 'attempt-expired');
  });

  it('refuses answers while offline when the policy forbids it', () => {
    assertRejected(
      'CONNECTION_INTERRUPTED',
      { type: 'ANSWER_REQUESTED' },
      'offline-answering-disabled',
      ONLINE,
    );
  });

  it('refuses answers before the attempt starts', () => {
    assertRejected('NOT_STARTED', { type: 'ANSWER_REQUESTED' }, 'invalid-transition');
    assertRejected('INSTRUCTIONS', { type: 'ANSWER_REQUESTED' }, 'invalid-transition');
    assertRejected('RECOVERING', { type: 'ANSWER_REQUESTED' }, 'invalid-transition');
  });

  it('refuses to answer or submit while a submission is pending', () => {
    assertRejected(
      'SUBMISSION_PENDING',
      { type: 'ANSWER_REQUESTED' },
      'submission-already-pending',
    );
  });

  it('refuses to submit before the attempt starts', () => {
    assertRejected('NOT_STARTED', { type: 'SUBMIT_REQUESTED' }, 'invalid-transition');
    assertRejected('INSTRUCTIONS', { type: 'SUBMIT_REQUESTED' }, 'invalid-transition');
    assertRejected('SUBMIT_CONFIRMATION', { type: 'ANSWER_REQUESTED' }, 'invalid-transition');
  });

  it('treats a finished attempt as terminal', () => {
    for (const from of ['SUBMITTED', 'RESULTS'] as const) {
      assertRejected(from, { type: 'ANSWER_REQUESTED' }, 'already-submitted');
      assertRejected(from, { type: 'SUBMIT_REQUESTED' }, 'already-submitted');
      assertRejected(from, { type: 'RECOVERY_STARTED' }, 'already-submitted');
    }
  });

  it('refuses recovery events outside recovery', () => {
    assertRejected('IN_PROGRESS', { type: 'RECOVERY_STARTED' }, 'invalid-transition');
    assertRejected('IN_PROGRESS', { type: 'RECOVERY_FOUND_ATTEMPT' }, 'invalid-transition');
    assertRejected('RECOVERING', { type: 'CONNECTION_LOST' }, 'invalid-transition');
  });

  it('refuses an expiry before the attempt exists', () => {
    assertRejected('NOT_STARTED', { type: 'TIMER_EXPIRED' }, 'invalid-transition');
  });

  it('refuses malformed flows', () => {
    assertRejected('NOT_STARTED', { type: 'SUBMIT_CANCELLED' }, 'invalid-transition');
    assertRejected('IN_PROGRESS', { type: 'SUBMIT_ACCEPTED', resultStatus: 'submitted' }, 'invalid-transition');
    assertRejected('SUBMIT_CONFIRMATION', { type: 'RESULT_LOADED' }, 'invalid-transition');
    assertRejected('IN_PROGRESS', { type: 'OPEN_INSTRUCTIONS' }, 'invalid-transition');
  });
});
