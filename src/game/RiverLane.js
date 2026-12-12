import {
  FELUCCA_HALF_LENGTHS,
  LANE_VISUAL_HALF_WIDTH,
} from './constants.js';

const LANE_WRAP_HALF = LANE_VISUAL_HALF_WIDTH + 2; // 28
const LANE_WRAP_SPAN = LANE_WRAP_HALF * 2; // 56

export function updateRiverBoats(boats, laneSpec, dt, elapsed) {
  const { direction, speed } = laneSpec;
  for (let i = 0; i < boats.length; i += 1) {
    const b = boats[i];
    b.x += direction * speed * dt;

    if (direction > 0 && b.x > LANE_WRAP_HALF) {
      b.x -= LANE_WRAP_SPAN;
    } else if (direction < 0 && b.x < -LANE_WRAP_HALF) {
      b.x += LANE_WRAP_SPAN;
    }

    if (b.mesh) {
      b.mesh.position.x = b.x;
      b.mesh.position.y = -0.14 + Math.sin(elapsed * 2.4 + b.phase) * 0.03;
      b.mesh.rotation.z = Math.sin(elapsed * 1.8 + b.phase) * 0.03;
    }
  }
}

export function findSupportingFelucca(playerX, boats, tolerance = 0.22) {
  if (!boats) return null;
  for (let i = 0; i < boats.length; i += 1) {
    const b = boats[i];
    const halfLen = FELUCCA_HALF_LENGTHS[b.size] ?? 1.45;
    if (Math.abs(playerX - b.x) <= halfLen + tolerance) {
      return b;
    }
  }
  return null;
}
