import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LANE_VISUAL_HALF_WIDTH,
  TRAIN_HALF_LENGTH,
  TRAIN_SPEED,
  TRAIN_WARNING_SECONDS,
} from '../src/game/constants.js';
import {
  createGeneratorState,
  generateLaneSpec,
} from '../src/game/LaneGenerator.js';
import { Player } from '../src/game/Player.js';
import {
  checkTrainCollision,
  createRailState,
  updateRailLane,
} from '../src/game/RailLane.js';
import {
  findSupportingFelucca,
  updateRiverBoats,
} from '../src/game/RiverLane.js';

test('generateLaneSpec generates river lanes with alternating directions and rail lanes', () => {
  const state = createGeneratorState();
  let sawRiver = false;
  let sawRail = false;
  let prevRiverSpec = null;

  for (let r = 3; r <= 120; r += 1) {
    const spec = generateLaneSpec(r, state);
    if (spec.type === 'river') {
      sawRiver = true;
      assert.ok(['short', 'medium', 'long'].includes(spec.boatSize));
      assert.ok(spec.count >= 4);
      if (prevRiverSpec && prevRiverSpec.row === r - 1) {
        assert.equal(spec.direction, -prevRiverSpec.direction);
      }
      prevRiverSpec = spec;
    } else {
      prevRiverSpec = null;
      if (spec.type === 'rail') {
        sawRail = true;
        assert.equal(spec.speed, TRAIN_SPEED);
        assert.equal(spec.warningDuration, TRAIN_WARNING_SECONDS);
      }
    }
  }

  assert.equal(sawRiver, true);
  assert.equal(sawRail, true);
});

test('RiverLane moves/wraps feluccas and detects boat support vs water', () => {
  const spec = { direction: 1, speed: 2.0 };
  const boats = [
    { size: 'medium', x: 0, phase: 0 },
    { size: 'short', x: LANE_VISUAL_HALF_WIDTH + 1.9, phase: 1 },
  ];

  // Supporting felucca at x=0 (halfLen=1.45 + tol=0.22 = 1.67)
  assert.equal(findSupportingFelucca(1.2, boats), boats[0]);
  assert.equal(findSupportingFelucca(3.0, boats), null);

  updateRiverBoats(boats, spec, 0.2, 1.0);
  assert.ok(boats[0].x > 0);
  assert.ok(boats[1].x < 0, 'Expected wrapped boat to wrap to negative x');
});

test('RailLane cycles idle -> warning -> passing -> idle and checks swept train collision', () => {
  const spec = {
    direction: 1,
    speed: TRAIN_SPEED,
    interval: 4.0,
    initialDelay: 0.2,
    warningDuration: 0.5,
  };
  let lastLights = null;
  const rail = createRailState(spec);
  rail.setWarningLights = (warningOn, blinkState) => {
    lastLights = { warningOn, blinkState };
  };

  assert.equal(rail.phase, 'idle');
  assert.equal(checkTrainCollision(0, rail), false);

  // Advance past initialDelay -> warning
  updateRailLane(rail, spec, 0.25, 0.25);
  assert.equal(rail.phase, 'warning');
  assert.equal(lastLights.warningOn, true);
  assert.equal(checkTrainCollision(0, rail), false);

  // Advance past warningDuration -> passing
  updateRailLane(rail, spec, 0.6, 0.85);
  assert.equal(rail.phase, 'passing');

  // Swept collision check across a single fast frame
  rail.prevTrainX = -TRAIN_HALF_LENGTH - 1;
  rail.trainX = TRAIN_HALF_LENGTH + 1;
  assert.equal(checkTrainCollision(0, rail), true);
  assert.equal(checkTrainCollision(20, rail), false);

  // Advance past exit -> back to idle
  rail.trainX = LANE_VISUAL_HALF_WIDTH + TRAIN_HALF_LENGTH + 7;
  updateRailLane(rail, spec, 0.1, 2.0);
  assert.equal(rail.phase, 'idle');
  assert.equal(lastLights.warningOn, false);
});

test('Player carries smoothly on feluccas and snaps to column when hopping onto land', () => {
  const player = new Player();
  player.row = 4;
  player.maxRow = 4;
  player.col = 1;
  player.mesh.position.set(1.0, 0.14, -4);

  // Drift by +1.35 while riding -> x = 2.35
  player.carryBy(1.35);
  assert.ok(Math.abs(player.mesh.position.x - 2.35) < 1e-6);

  // Hop forward onto another river lane: preserves continuous X = 2.35
  const hoppedRiver = player.tryHop('forward', () => false, {
    fromRiver: true,
    toRiver: true,
  });
  assert.equal(hoppedRiver, true);
  assert.ok(Math.abs(player.targetPos.x - 2.35) < 1e-6);

  // Finish hop manually and hop forward onto solid land: snaps to col 2 (x = 2)
  player.isHopping = false;
  player.mesh.position.copy(player.targetPos);
  const hoppedLand = player.tryHop('forward', () => false, {
    fromRiver: true,
    toRiver: false,
  });
  assert.equal(hoppedLand, true);
  assert.equal(player.col, 2);
  assert.equal(player.targetPos.x, 2);
});
