import {
  LANE_VISUAL_HALF_WIDTH,
  PLAYER_HALF_WIDTH,
  VEHICLE_HALF_LENGTHS,
} from './constants.js';

const LANE_WRAP_HALF = LANE_VISUAL_HALF_WIDTH + 2; // 28
const LANE_WRAP_SPAN = LANE_WRAP_HALF * 2; // 56

export function checkVehicleCollision(
  playerX,
  vehicles,
  playerHalfWidth = PLAYER_HALF_WIDTH
) {
  if (!vehicles) return null;
  for (let i = 0; i < vehicles.length; i += 1) {
    const v = vehicles[i];
    const halfLen = VEHICLE_HALF_LENGTHS[v.type] ?? 0.6;
    if (Math.abs(playerX - v.x) < playerHalfWidth + halfLen) {
      return v;
    }
  }
  return null;
}

function forwardDistance(fromX, toX, direction) {
  let d = (toX - fromX) * direction;
  if (d < 0) d += LANE_WRAP_SPAN;
  return d;
}

function updateTuktukLaneChange(v, direction, dt, context) {
  v.laneOffset ??= 0;
  v.laneChangeFrom ??= v.laneOffset;
  v.laneChangeTo ??= v.laneOffset;
  v.laneChangeProgress ??= 1;
  v.laneChangeDuration ??= 0.45;
  v.nextLaneChangeCooldown ??= 1.2;
  v.laneChangeDirPref ??= 1;

  if (v.laneChangeProgress < 1) {
    v.laneChangeProgress = Math.min(1, v.laneChangeProgress + dt / v.laneChangeDuration);
    const ease = 0.5 - 0.5 * Math.cos(v.laneChangeProgress * Math.PI);
    const prevZ = v.zOffset ?? -v.laneChangeFrom;
    const currentOffset = v.laneChangeFrom + (v.laneChangeTo - v.laneChangeFrom) * ease;
    v.zOffset = -currentOffset;

    const vz = dt > 0 ? (v.zOffset - prevZ) / dt : 0;
    v.yawOffset = Math.max(
      -0.45,
      Math.min(0.45, -direction * Math.atan2(vz, Math.max(1, v.currentSpeed)))
    );

    if (v.laneChangeProgress >= 1) {
      v.laneOffset = v.laneChangeTo;
      v.zOffset = v.laneOffset === 0 ? 0 : -v.laneOffset;
      v.yawOffset = 0;
      v.nextLaneChangeCooldown = 1.4 + ((v.phase ?? 0) % 2.0);
    }
    return;
  }

  v.zOffset = v.laneOffset === 0 ? 0 : -v.laneOffset;
  v.yawOffset = 0;

  if (!context || typeof context.getAdjacentRoadLane !== 'function') return;

  v.nextLaneChangeCooldown -= dt;
  if (v.nextLaneChangeCooldown > 0 || Math.abs(v.x) >= 12) return;

  const candidates =
    v.laneOffset !== 0 ? [0] : [v.laneChangeDirPref, -v.laneChangeDirPref];

  for (const offset of candidates) {
    const targetRow = context.row + offset;
    const targetLane = context.getAdjacentRoadLane(targetRow);
    if (!targetLane) continue;

    const blocked = targetLane.vehicles.some((other) => {
      if (other === v) return false;
      return Math.abs(other.x - v.x) < 2.4;
    });
    if (blocked) continue;

    v.laneChangeFrom = v.laneOffset;
    v.laneChangeTo = offset;
    v.laneChangeProgress = 0;
    if (v.laneOffset === 0) {
      v.laneChangeDirPref *= -1;
    }
    return;
  }

  v.nextLaneChangeCooldown = 0.5;
}

function updatePoliceLaneChange(v, direction, dt, context) {
  v.laneOffset ??= 0;
  v.laneChangeFrom ??= v.laneOffset;
  v.laneChangeTo ??= v.laneOffset;
  v.laneChangeProgress ??= 1;
  v.laneChangeDuration ??= 0.26;
  v.nextLaneChangeCooldown ??= 0.4;
  v.laneChangeDirPref ??= 1;

  if (v.laneChangeProgress < 1) {
    v.laneChangeProgress = Math.min(1, v.laneChangeProgress + dt / v.laneChangeDuration);
    const ease = 0.5 - 0.5 * Math.cos(v.laneChangeProgress * Math.PI);
    const prevZ = v.zOffset ?? (v.laneChangeFrom === 0 ? 0 : -v.laneChangeFrom);
    const currentOffset = v.laneChangeFrom + (v.laneChangeTo - v.laneChangeFrom) * ease;
    v.zOffset = currentOffset === 0 ? 0 : -currentOffset;

    const vz = dt > 0 ? (v.zOffset - prevZ) / dt : 0;
    v.yawOffset = Math.max(
      -0.55,
      Math.min(0.55, -direction * Math.atan2(vz, Math.max(1, v.currentSpeed)))
    );

    if (v.laneChangeProgress >= 1) {
      v.laneOffset = v.laneChangeTo;
      v.zOffset = v.laneOffset === 0 ? 0 : -v.laneOffset;
      v.yawOffset = 0;
      v.nextLaneChangeCooldown = 0.45 + ((v.phase ?? 0) % 0.65);
    }
    return;
  }

  v.zOffset = v.laneOffset === 0 ? 0 : -v.laneOffset;
  v.yawOffset = 0;

  if (!context || typeof context.getAdjacentRoadLane !== 'function') return;

  v.nextLaneChangeCooldown -= dt;

  // Check for a slower vehicle ahead in the current effective row
  let blockedAhead = false;
  const currentLane = context.getAdjacentRoadLane(context.row + v.laneOffset);
  if (currentLane) {
    for (const other of currentLane.vehicles) {
      if (other === v || other.type === 'police') continue;
      const dist = (other.x - v.x) * direction;
      if (dist > 0 && dist < 4.5) {
        blockedAhead = true;
        break;
      }
    }
  }

  if (!blockedAhead && (v.nextLaneChangeCooldown > 0 || Math.abs(v.x) >= 14)) {
    return;
  }

  const candidates =
    v.laneOffset !== 0 ? [0] : [v.laneChangeDirPref, -v.laneChangeDirPref];

  for (const offset of candidates) {
    const targetRow = context.row + offset;
    const targetLane = context.getAdjacentRoadLane(targetRow);
    if (!targetLane) continue;

    const blocked = targetLane.vehicles.some((other) => {
      if (other === v) return false;
      return Math.abs(other.x - v.x) < 1.9;
    });
    if (blocked) continue;

    v.laneChangeFrom = v.laneOffset;
    v.laneChangeTo = offset;
    v.laneChangeProgress = 0;
    if (v.laneOffset === 0) {
      v.laneChangeDirPref *= -1;
    }
    return;
  }

  v.nextLaneChangeCooldown = 0.2;
}

export function updateRoadVehicles(vehicles, laneSpec, dt, elapsed, context = null) {
  const { direction, speed } = laneSpec;

  for (let i = 0; i < vehicles.length; i += 1) {
    const v = vehicles[i];
    let targetSpeed = speed;

    if (v.type === 'microbus') {
      // Check if we're too close to the vehicle ahead in the same lane
      let minAheadDist = Infinity;
      for (let j = 0; j < vehicles.length; j += 1) {
        if (i === j || vehicles[j].type === 'police') continue;
        const dist = forwardDistance(v.x, vehicles[j].x, direction);
        if (dist > 0.01 && dist < minAheadDist) {
          minAheadDist = dist;
        }
      }

      if (v.isStopped) {
        v.stopTimer -= dt;
        targetSpeed = 0;
        if (v.stopTimer <= 0) {
          v.isStopped = false;
          v.nextStopCooldown = 2.6 + (v.phase % 2.4);
        }
      } else {
        v.nextStopCooldown -= dt;
        if (v.nextStopCooldown <= 0 && Math.abs(v.x) < 9 && minAheadDist > 3.6) {
          v.isStopped = true;
          v.stopTimer = 0.9 + (v.phase % 0.5);
          targetSpeed = 0;
        }
      }

      if (minAheadDist < 2.8) {
        targetSpeed = 0;
      }

      const accel = targetSpeed < v.currentSpeed ? 9.5 : 4.5;
      v.currentSpeed += (targetSpeed - v.currentSpeed) * Math.min(1, accel * dt);

      const braking = targetSpeed < 0.5 || v.currentSpeed < speed * 0.45;
      if (v.setBraking) {
        v.setBraking(braking);
      }
      v.braking = braking;
    } else if (v.type === 'police') {
      v.currentSpeed = v.speed ?? Math.max(9.0, speed * 1.9);
      v.setSirenPhase?.(Math.floor(elapsed * 8) % 2 === 0);
    } else {
      v.currentSpeed = speed;
    }

    v.x += direction * v.currentSpeed * dt;

    if (v.isTransient) {
      if (
        (direction > 0 && v.x > LANE_WRAP_HALF + 1) ||
        (direction < 0 && v.x < -LANE_WRAP_HALF - 1)
      ) {
        v.expired = true;
      }
    } else if (direction > 0 && v.x > LANE_WRAP_HALF) {
      v.x -= LANE_WRAP_SPAN;
    } else if (direction < 0 && v.x < -LANE_WRAP_HALF) {
      v.x += LANE_WRAP_SPAN;
    }

    if (v.type === 'tuktuk') {
      updateTuktukLaneChange(v, direction, dt, context);
    } else if (v.type === 'police') {
      updatePoliceLaneChange(v, direction, dt, context);
    } else {
      v.zOffset = 0;
      v.yawOffset = 0;
    }

    if (v.mesh) {
      v.mesh.position.x = v.x;
      v.mesh.position.z = v.zOffset;
      v.mesh.rotation.y = (direction > 0 ? 0 : Math.PI) + v.yawOffset;
    }
  }

  for (let i = vehicles.length - 1; i >= 0; i -= 1) {
    if (vehicles[i].expired) {
      const [removed] = vehicles.splice(i, 1);
      removed.mesh?.parent?.remove(removed.mesh);
    }
  }
}
