import test from 'node:test';
import assert from 'node:assert/strict';

import { isEditableTarget } from '../src/game/InputManager.js';
import {
  LeaderboardService,
  validatePlayerName,
} from '../src/game/LeaderboardService.js';

test('validatePlayerName accepts trimmed English and Arabic names (2-16 chars) and rejects invalid input', () => {
  assert.deepEqual(validatePlayerName('  Ahmed  '), {
    valid: true,
    trimmed: 'Ahmed',
    error: null,
  });
  assert.deepEqual(validatePlayerName('  مصطفى  '), {
    valid: true,
    trimmed: 'مصطفى',
    error: null,
  });
  assert.deepEqual(validatePlayerName('Ali_2-Cairo'), {
    valid: true,
    trimmed: 'Ali_2-Cairo',
    error: null,
  });

  // Too short / too long
  assert.equal(validatePlayerName(' A ').valid, false);
  assert.equal(validatePlayerName('12345678901234567').valid, false);

  // Disallowed HTML / punctuation
  assert.equal(validatePlayerName('<b>Ahmed</b>').valid, false);
  assert.equal(validatePlayerName('a;drop table').valid, false);
});

test('isEditableTarget detects form inputs so typing does not move the player', () => {
  assert.equal(isEditableTarget({ tagName: 'INPUT' }), true);
  assert.equal(isEditableTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(isEditableTarget({ tagName: 'SELECT' }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isEditableTarget({ tagName: 'CANVAS', isContentEditable: false }), false);
  assert.equal(isEditableTarget(null), false);
});

test('LeaderboardService degrades gracefully when Supabase env vars are missing', async () => {
  const svc = new LeaderboardService({ url: '', publishableKey: '' });
  assert.equal(svc.isConfigured, false);

  const sess = await svc.ensureSession();
  assert.equal(sess.userId, null);

  const sub = await svc.submitScore('Ahmed', 10);
  assert.equal(sub.ok, false);
  assert.equal(sub.offline, true);

  const lb = await svc.fetchLeaderboard();
  assert.equal(lb.ok, false);
  assert.deepEqual(lb.top, []);
});
