import {
  LANE_VISUAL_HALF_WIDTH,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
  VEHICLE_HALF_LENGTHS,
} from './constants.js';

export function getDifficulty(row) {
  return Math.min(1, Math.max(0, (row - 2) / 120));
}

export function isPavementPassable(blockedCols) {
  let openCount = 0;
  for (let c = PLAYABLE_MIN_COL; c <= PLAYABLE_MAX_COL; c += 1) {
    if (!blockedCols.has(c)) {
      openCount += 1;
    }
  }
  return openCount >= 4;
}

export function createGeneratorState() {
  const allCols = new Set();
  for (let c = PLAYABLE_MIN_COL; c <= PLAYABLE_MAX_COL; c += 1) {
    allCols.add(c);
  }
  return {
    remainingInCluster: 0,
    clusterType: 'pavement',
    lastDirection: 1,
    prevOpenCols: allCols,
  };
}

function pickVehicleType(row, rng) {
  const r = rng();
  if (row < 6) {
    if (r < 0.4) return 'car';
    return r < 0.75 ? 'microbus' : 'tuktuk';
  }
  if (r < 0.35) return 'car';
  if (r < 0.63) return 'microbus';
  if (r < 0.83) return 'tuktuk';
  return 'motorbike';
}

function computeRoadTraffic(vehicleType, difficulty, rng) {
  let speed;
  let minGap;
  if (vehicleType === 'microbus') {
    speed = 2.5 + difficulty * 1.8 + rng() * 0.4;
    minGap = 4.2 - difficulty * 0.6;
  } else if (vehicleType === 'car') {
    speed = 3.4 + difficulty * 2.3 + rng() * 0.6;
    minGap = 4.0 - difficulty * 0.5;
  } else if (vehicleType === 'tuktuk') {
    speed = 3.3 + difficulty * 2.1 + rng() * 0.5;
    minGap = 3.8 - difficulty * 0.4;
  } else {
    speed = 5.0 + difficulty * 2.8 + rng() * 0.6;
    minGap = 4.8 - difficulty * 0.8;
  }

  minGap = Math.max(3.4, minGap);
  const halfLen = VEHICLE_HALF_LENGTHS[vehicleType];
  const span = LANE_VISUAL_HALF_WIDTH * 2 + 4; // 56
  const step = halfLen * 2 + minGap + rng() * 2.2;
  const count = Math.max(2, Math.min(6, Math.floor(span / step)));
  const spacing = span / count;

  return { speed, count, spacing, gap: spacing - halfLen * 2 };
}

function generateBlockedCols(prevOpenCols, rng) {
  const cols = [];
  for (let c = PLAYABLE_MIN_COL; c <= PLAYABLE_MAX_COL; c += 1) {
    cols.push(c);
  }

  const targetBlocked = 1 + Math.floor(rng() * 3); // 1..3 obstacles
  const blocked = new Set();

  for (let attempt = 0; attempt < 20 && blocked.size < targetBlocked; attempt += 1) {
    const c = cols[Math.floor(rng() * cols.length)];
    if (blocked.has(c)) continue;

    blocked.add(c);
    // Ensure at least 2 columns overlap with prevOpenCols and overall >= 4 open
    let overlap = 0;
    for (const oc of prevOpenCols) {
      if (!blocked.has(oc)) overlap += 1;
    }
    if (overlap < 2 || !isPavementPassable(blocked)) {
      blocked.delete(c);
    }
  }

  return blocked;
}

export function generateLaneSpec(row, state, rng = Math.random) {
  if (row <= 2) {
    const allOpen = new Set();
    for (let c = PLAYABLE_MIN_COL; c <= PLAYABLE_MAX_COL; c += 1) {
      allOpen.add(c);
    }
    state.prevOpenCols = allOpen;
    return {
      row,
      type: 'pavement',
      blockedCols: new Set(),
    };
  }

  const difficulty = getDifficulty(row);

  if (state.remainingInCluster <= 0) {
    if (state.clusterType === 'pavement') {
      state.clusterType = 'road';
      const maxRoadLen = row < 10 ? 2 : Math.min(5, 2 + Math.floor(difficulty * 3.5));
      state.remainingInCluster = 1 + Math.floor(rng() * maxRoadLen);
    } else {
      state.clusterType = 'pavement';
      state.remainingInCluster = 1 + Math.floor(rng() * 2);
    }
  }

  state.remainingInCluster -= 1;

  if (state.clusterType === 'road') {
    const vehicleType = pickVehicleType(row, rng);
    const direction = rng() < 0.72 ? -state.lastDirection : state.lastDirection;
    state.lastDirection = direction;

    const { speed, count, spacing, gap } = computeRoadTraffic(
      vehicleType,
      difficulty,
      rng
    );

    const openCols = new Set();
    for (let c = PLAYABLE_MIN_COL; c <= PLAYABLE_MAX_COL; c += 1) {
      openCols.add(c);
    }
    state.prevOpenCols = openCols;

    return {
      row,
      type: 'road',
      vehicleType,
      direction,
      speed,
      count,
      spacing,
      gap,
      phaseOffset: rng() * spacing,
    };
  }

  const blockedCols = generateBlockedCols(state.prevOpenCols, rng);
  const openCols = new Set();
  for (let c = PLAYABLE_MIN_COL; c <= PLAYABLE_MAX_COL; c += 1) {
    if (!blockedCols.has(c)) openCols.add(c);
  }
  state.prevOpenCols = openCols;

  return {
    row,
    type: 'pavement',
    blockedCols,
  };
}
