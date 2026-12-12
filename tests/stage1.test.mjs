import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CAMERA_MIN_HALF_H,
  CAMERA_MIN_HALF_W,
  CAMERA_MOBILE_ZOOM,
  LANES_AHEAD,
  LANES_BEHIND,
  MAX_BACKTRACK_ROWS,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
  SWIPE_THRESHOLD_PX,
} from '../src/game/constants.js';
import { CameraController } from '../src/game/CameraController.js';
import { classifyTouchGesture } from '../src/game/InputManager.js';
import { computeLaneWindow } from '../src/game/LaneManager.js';
import { canMoveTo, getNextGridPos, gridToWorld } from '../src/game/Player.js';

test('canMoveTo enforces playable column bounds and backtrack limit', () => {
  assert.equal(canMoveTo(0, 0, 0), true);
  assert.equal(canMoveTo(PLAYABLE_MIN_COL, 0, 0), true);
  assert.equal(canMoveTo(PLAYABLE_MAX_COL, 0, 0), true);
  assert.equal(canMoveTo(PLAYABLE_MIN_COL - 1, 0, 0), false);
  assert.equal(canMoveTo(PLAYABLE_MAX_COL + 1, 0, 0), false);

  const maxRow = 10;
  assert.equal(canMoveTo(0, maxRow - MAX_BACKTRACK_ROWS, maxRow), true);
  assert.equal(canMoveTo(0, maxRow - MAX_BACKTRACK_ROWS - 1, maxRow), false);
});

test('getNextGridPos and gridToWorld map all 4 directions accurately', () => {
  assert.deepEqual(getNextGridPos(2, 5, 'forward'), { col: 2, row: 6 });
  assert.deepEqual(getNextGridPos(2, 5, 'back'), { col: 2, row: 4 });
  assert.deepEqual(getNextGridPos(2, 5, 'left'), { col: 1, row: 5 });
  assert.deepEqual(getNextGridPos(2, 5, 'right'), { col: 3, row: 5 });

  assert.deepEqual(gridToWorld(0, 0), { x: 0, z: -0 });
  assert.deepEqual(gridToWorld(3, 7), { x: 3, z: -7 });
});

test('classifyTouchGesture distinguishes taps and 4 swipe directions', () => {
  assert.equal(classifyTouchGesture(0, 0), 'forward');
  assert.equal(classifyTouchGesture(10, -12), 'forward');
  assert.equal(classifyTouchGesture(SWIPE_THRESHOLD_PX - 1, 0), 'forward');

  assert.equal(classifyTouchGesture(50, 5), 'right');
  assert.equal(classifyTouchGesture(-50, -5), 'left');
  assert.equal(classifyTouchGesture(5, 50), 'back');
  assert.equal(classifyTouchGesture(-5, -50), 'forward');
});

test('computeLaneWindow shifts with maxRow and keeps window size constant', () => {
  const expectedSize = LANES_BEHIND + LANES_AHEAD + 1;

  const w0 = computeLaneWindow(0);
  assert.equal(w0.minRow, -LANES_BEHIND);
  assert.equal(w0.maxRow, LANES_AHEAD);
  assert.equal(w0.maxRow - w0.minRow + 1, expectedSize);

  const w25 = computeLaneWindow(25);
  assert.equal(w25.minRow, 25 - LANES_BEHIND);
  assert.equal(w25.maxRow, 25 + LANES_AHEAD);
  assert.equal(w25.maxRow - w25.minRow + 1, expectedSize);
});

test('CameraController zooms in 15% on mobile without changing desktop framing', () => {
  const cam = new CameraController(1280, 800);
  assert.equal(cam.camera.top, CAMERA_MIN_HALF_H);

  cam.resize(390, 844);
  assert.ok(Math.abs(cam.camera.right - CAMERA_MIN_HALF_W / CAMERA_MOBILE_ZOOM) < 1e-6);
});
