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

export function updateRoadVehicles(vehicles, laneSpec, dt, elapsed) {
  const { direction, speed } = laneSpec;

  for (let i = 0; i < vehicles.length; i += 1) {
    const v = vehicles[i];
    let targetSpeed = speed;

    if (v.type === 'microbus') {
      // Check if we're too close to the vehicle ahead in the same lane
      let minAheadDist = Infinity;
      for (let j = 0; j < vehicles.length; j += 1) {
        if (i === j) continue;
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
    } else {
      v.currentSpeed = speed;
    }

    v.x += direction * v.currentSpeed * dt;

    if (direction > 0 && v.x > LANE_WRAP_HALF) {
      v.x -= LANE_WRAP_SPAN;
    } else if (direction < 0 && v.x < -LANE_WRAP_HALF) {
      v.x += LANE_WRAP_SPAN;
    }

    if (v.type === 'tuktuk') {
      v.zOffset = Math.sin(elapsed * v.zigzagFreq + v.phase) * 0.16;
      v.yawOffset = Math.cos(elapsed * v.zigzagFreq + v.phase) * 0.12 * direction;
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
}
