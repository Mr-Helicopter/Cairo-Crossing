import test from 'node:test';
import assert from 'node:assert/strict';

import { LANE_VISUAL_HALF_WIDTH } from '../src/game/constants.js';
import {
  createGeneratorState,
  generateLaneSpec,
  isPavementPassable,
} from '../src/game/LaneGenerator.js';
import {
  checkVehicleCollision,
  updateRoadVehicles,
} from '../src/game/TrafficLane.js';

test('generateLaneSpec keeps rows 0..2 clear and generates passable roads/pavements', () => {
  const state = createGeneratorState();

  for (let r = 0; r <= 2; r += 1) {
    const spec = generateLaneSpec(r, state);
    assert.equal(spec.type, 'pavement');
    assert.equal(spec.blockedCols.size, 0);
  }

  let sawRoad = false;
  let sawCar = false;
  let sawPavement = false;
  for (let r = 3; r <= 80; r += 1) {
    const spec = generateLaneSpec(r, state);
    if (spec.type === 'road') {
      sawRoad = true;
      if (spec.vehicleType === 'car') sawCar = true;
      assert.ok(['microbus', 'car', 'tuktuk', 'motorbike'].includes(spec.vehicleType));
      assert.ok(spec.speed > 2);
      assert.ok(spec.gap >= 3.0, `Expected passable gap >= 3.0, got ${spec.gap}`);
    } else {
      sawPavement = true;
      assert.equal(isPavementPassable(spec.blockedCols), true);
    }
  }

  assert.equal(sawRoad, true);
  assert.equal(sawCar, true);
  assert.equal(sawPavement, true);
});

test('checkVehicleCollision detects hits and misses accurately', () => {
  const vehicles = [
    { type: 'microbus', x: 3.0 },
    { type: 'tuktuk', x: -4.0 },
    { type: 'motorbike', x: 0.0 },
    { type: 'car', x: -8.0 },
  ];

  // Direct hit on motorbike at x=0
  assert.equal(checkVehicleCollision(0.1, vehicles)?.type, 'motorbike');
  // Miss between motorbike and microbus
  assert.equal(checkVehicleCollision(1.3, vehicles), null);
  // Edge hit on microbus (half-length 1.02 + player 0.3 = 1.32)
  assert.equal(checkVehicleCollision(1.75, vehicles)?.type, 'microbus');
  // Hit on tuk-tuk
  assert.equal(checkVehicleCollision(-3.3, vehicles)?.type, 'tuktuk');
  // Hit on car (half-length 0.78 + player 0.3 = 1.08)
  assert.equal(checkVehicleCollision(-7.0, vehicles)?.type, 'car');
});

test('updateRoadVehicles wraps vehicles, triggers microbus stop, and zigzags tuk-tuks', () => {
  const microbusSpec = { direction: 1, speed: 4.0 };
  let brakeState = false;
  const microbuses = [
    {
      type: 'microbus',
      x: 0,
      currentSpeed: 4.0,
      isStopped: false,
      stopTimer: 0,
      nextStopCooldown: 0.01,
      phase: 1.0,
      setBraking: (b) => {
        brakeState = b;
      },
    },
    {
      type: 'microbus',
      x: LANE_VISUAL_HALF_WIDTH + 1.9,
      currentSpeed: 4.0,
      isStopped: false,
      stopTimer: 0,
      nextStopCooldown: 10,
      phase: 2.0,
    },
  ];

  // Step 1: triggers stop on first microbus and wraps second microbus
  updateRoadVehicles(microbuses, microbusSpec, 0.2, 1.0);
  assert.equal(microbuses[0].isStopped, true);
  assert.ok(microbuses[0].currentSpeed < 4.0);
  assert.equal(brakeState, true);
  assert.ok(microbuses[1].x < 0, 'Expected wrapped vehicle to wrap to negative x');

  // Tuk-tuk lane change into adjacent road lane
  const tuktukSpec = { direction: -1, speed: 3.5 };
  const tuktuks = [
    {
      type: 'tuktuk',
      x: 2,
      currentSpeed: 3.5,
      phase: 0.5,
      zOffset: 0,
      yawOffset: 0,
      laneOffset: 0,
      laneChangeFrom: 0,
      laneChangeTo: 0,
      laneChangeProgress: 1,
      laneChangeDuration: 0.45,
      nextLaneChangeCooldown: 0.05,
      laneChangeDirPref: 1,
    },
  ];
  const adjacentLane = { spec: { type: 'road' }, vehicles: [] };
  const context = {
    row: 5,
    getAdjacentRoadLane: (targetRow) => (targetRow === 6 ? adjacentLane : null),
  };

  // Trigger lane change
  updateRoadVehicles(tuktuks, tuktukSpec, 0.1, 1.0, context);
  assert.ok(tuktuks[0].x < 2);
  assert.equal(tuktuks[0].laneChangeTo, 1);

  // Mid-change: zOffset is between 0 and -1, yawOffset != 0
  updateRoadVehicles(tuktuks, tuktukSpec, 0.2, 1.2, context);
  assert.ok(tuktuks[0].zOffset < 0 && tuktuks[0].zOffset > -1);
  assert.notEqual(tuktuks[0].yawOffset, 0);

  // Finish lane change
  updateRoadVehicles(tuktuks, tuktukSpec, 0.3, 1.5, context);
  assert.equal(tuktuks[0].laneOffset, 1);
  assert.equal(tuktuks[0].zOffset, -1);
  assert.equal(tuktuks[0].yawOffset, 0);

  // Isolated road (no adjacent road lane): tuk-tuk stays at zOffset === 0
  const isolatedTuktuks = [
    {
      type: 'tuktuk',
      x: 2,
      currentSpeed: 3.5,
      phase: 0.5,
      zOffset: 0,
      yawOffset: 0,
      laneOffset: 0,
      laneChangeFrom: 0,
      laneChangeTo: 0,
      laneChangeProgress: 1,
      laneChangeDuration: 0.45,
      nextLaneChangeCooldown: 0.01,
      laneChangeDirPref: 1,
    },
  ];
  updateRoadVehicles(isolatedTuktuks, tuktukSpec, 0.2, 2.0, {
    row: 5,
    getAdjacentRoadLane: () => null,
  });
  assert.equal(isolatedTuktuks[0].zOffset, 0);
});
