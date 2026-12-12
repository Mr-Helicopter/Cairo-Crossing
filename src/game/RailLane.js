import {
  LANE_VISUAL_HALF_WIDTH,
  PLAYER_HALF_WIDTH,
  TRAIN_HALF_LENGTH,
} from './constants.js';

const LANE_WRAP_HALF = LANE_VISUAL_HALF_WIDTH + 2; // 28

export function createRailState(spec) {
  const startX = -spec.direction * 36;
  return {
    phase: 'idle',
    timer: spec.initialDelay,
    trainX: startX,
    prevTrainX: startX,
    warningOn: false,
    blinkState: false,
    mesh: null,
    setWarningLights: null,
  };
}

export function updateRailLane(railState, spec, dt, elapsed) {
  if (!railState) return;

  if (railState.phase === 'idle') {
    railState.timer -= dt;
    railState.warningOn = false;
    railState.blinkState = false;
    if (railState.mesh) {
      railState.mesh.visible = false;
    }
    if (railState.timer <= 0) {
      railState.phase = 'warning';
      railState.timer = spec.warningDuration;
      railState.warningOn = true;
    }
  } else if (railState.phase === 'warning') {
    railState.timer -= dt;
    railState.warningOn = true;
    railState.blinkState = Math.floor(elapsed * 10) % 2 === 0;
    if (railState.timer <= 0) {
      railState.phase = 'passing';
      railState.trainX = -spec.direction * (LANE_WRAP_HALF + TRAIN_HALF_LENGTH + 2);
      railState.prevTrainX = railState.trainX;
      if (railState.mesh) {
        railState.mesh.position.x = railState.trainX;
        railState.mesh.visible = true;
      }
    }
  } else if (railState.phase === 'passing') {
    railState.warningOn = true;
    railState.blinkState = Math.floor(elapsed * 10) % 2 === 0;
    railState.prevTrainX = railState.trainX;
    railState.trainX += spec.direction * spec.speed * dt;
    if (railState.mesh) {
      railState.mesh.position.x = railState.trainX;
      railState.mesh.visible = true;
    }

    const exitLimit = LANE_WRAP_HALF + TRAIN_HALF_LENGTH + 4;
    if (
      (spec.direction > 0 && railState.trainX > exitLimit) ||
      (spec.direction < 0 && railState.trainX < -exitLimit)
    ) {
      railState.phase = 'idle';
      railState.timer = spec.interval;
      railState.warningOn = false;
      railState.blinkState = false;
      if (railState.mesh) {
        railState.mesh.visible = false;
      }
    }
  }

  railState.setWarningLights?.(railState.warningOn, railState.blinkState);
}

export function checkTrainCollision(
  playerX,
  railState,
  playerHalfWidth = PLAYER_HALF_WIDTH
) {
  if (!railState || railState.phase !== 'passing') return false;
  const minX =
    Math.min(railState.prevTrainX, railState.trainX) -
    TRAIN_HALF_LENGTH -
    playerHalfWidth;
  const maxX =
    Math.max(railState.prevTrainX, railState.trainX) +
    TRAIN_HALF_LENGTH +
    playerHalfWidth;
  return playerX >= minX && playerX <= maxX;
}
