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
    } else if (spec.type === 'pavement') {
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
    { type: 'police', x: 10.0 },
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
  // Hit on police car (half-length 0.82 + player 0.3 = 1.12)
  assert.equal(checkVehicleCollision(9.0, vehicles)?.type, 'police');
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

test('police cars speed through traffic, flash sirens, swerve aggressively, and despawn', () => {
  const sirenPhases = [];
  const policeCar = {
    type: 'police',
    x: 0,
    speed: 10.5,
    currentSpeed: 10.5,
    isTransient: true,
    phase: 0.2,
    zOffset: 0,
    yawOffset: 0,
    laneOffset: 0,
    laneChangeFrom: 0,
    laneChangeTo: 0,
    laneChangeProgress: 1,
    laneChangeDuration: 0.26,
    nextLaneChangeCooldown: 5.0,
    laneChangeDirPref: 1,
    setSirenPhase: (p) => sirenPhases.push(p),
  };
  const slowerAhead = {
    type: 'car',
    x: 3.0,
    currentSpeed: 3.0,
  };
  const hostLane = { spec: { type: 'road' }, vehicles: [policeCar, slowerAhead] };
  const adjacentLane = { spec: { type: 'road' }, vehicles: [] };
  const context = {
    row: 10,
    getAdjacentRoadLane: (r) => {
      if (r === 10) return hostLane;
      if (r === 11) return adjacentLane;
      return null;
    },
  };

  // Step 1: siren toggles, police car moves fast and reactively swerves around slowerAhead
  updateRoadVehicles(hostLane.vehicles, { direction: 1, speed: 3.0 }, 0.1, 0.0, context);
  assert.ok(policeCar.x > 0.9, 'Expected police car to move at high speed');
  assert.equal(policeCar.laneChangeTo, 1, 'Expected reactive swerve around slower vehicle ahead');

  updateRoadVehicles(hostLane.vehicles, { direction: 1, speed: 3.0 }, 0.15, 0.15, context);
  assert.ok(sirenPhases.includes(true) && sirenPhases.includes(false), 'Expected siren to flash');
  assert.ok(policeCar.zOffset < 0 && policeCar.zOffset > -1);
  assert.notEqual(policeCar.yawOffset, 0);

  // Finish swerve
  updateRoadVehicles(hostLane.vehicles, { direction: 1, speed: 3.0 }, 0.2, 0.35, context);
  assert.equal(policeCar.laneOffset, 1);
  assert.equal(policeCar.zOffset, -1);

  // Move past exit boundary -> transient despawn
  policeCar.x = LANE_VISUAL_HALF_WIDTH + 3.2;
  updateRoadVehicles(hostLane.vehicles, { direction: 1, speed: 3.0 }, 0.1, 0.45, context);
  assert.equal(hostLane.vehicles.includes(policeCar), false);
});
