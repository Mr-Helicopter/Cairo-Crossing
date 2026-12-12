import * as THREE from 'three';
import {
  COLORS,
  HOP_DURATION,
  HOP_HEIGHT,
  MAX_BACKTRACK_ROWS,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
  TILE_SIZE,
} from './constants.js';

const DIR_YAW = {
  forward: 0,
  left: Math.PI / 2,
  back: Math.PI,
  right: -Math.PI / 2,
};

export function canMoveTo(col, row, maxRow) {
  return (
    col >= PLAYABLE_MIN_COL &&
    col <= PLAYABLE_MAX_COL &&
    row >= maxRow - MAX_BACKTRACK_ROWS
  );
}

export function getNextGridPos(col, row, direction) {
  switch (direction) {
    case 'forward':
      return { col, row: row + 1 };
    case 'back':
      return { col, row: row - 1 };
    case 'left':
      return { col: col - 1, row };
    case 'right':
      return { col: col + 1, row };
    default:
      return { col, row };
  }
}

export function gridToWorld(col, row) {
  return {
    x: col * TILE_SIZE,
    z: -row * TILE_SIZE,
  };
}

function makeBox(w, h, d, color) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshLambertMaterial({ color });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function shortestAngleDiff(from, to) {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class Player {
  constructor() {
    this.mesh = new THREE.Group();
    this.visual = new THREE.Group();
    this.mesh.add(this.visual);

    this._buildModel();

    this.col = 0;
    this.row = 0;
    this.maxRow = 0;
    this.isHopping = false;
    this.hopElapsed = 0;
    this.facingYaw = 0;

    this.startPos = new THREE.Vector3(0, 0, 0);
    this.targetPos = new THREE.Vector3(0, 0, 0);
  }

  _buildModel() {
    // Shoes
    const leftShoe = makeBox(0.16, 0.1, 0.24, COLORS.playerDetail);
    leftShoe.position.set(-0.12, 0.05, -0.02);
    const rightShoe = makeBox(0.16, 0.1, 0.24, COLORS.playerDetail);
    rightShoe.position.set(0.12, 0.05, -0.02);

    // Galabeya / tunic body
    const tunic = makeBox(0.46, 0.44, 0.34, COLORS.playerTunic);
    tunic.position.set(0, 0.32, 0);

    // Terracotta vest / sash
    const vest = makeBox(0.49, 0.22, 0.36, COLORS.playerVest);
    vest.position.set(0, 0.42, 0);

    // Head
    const head = makeBox(0.36, 0.32, 0.32, COLORS.playerSkin);
    head.position.set(0, 0.7, 0);

    // Eyes facing -Z (forward)
    const leftEye = makeBox(0.06, 0.06, 0.04, COLORS.playerDetail);
    leftEye.position.set(-0.08, 0.73, -0.16);
    const rightEye = makeBox(0.06, 0.06, 0.04, COLORS.playerDetail);
    rightEye.position.set(0.08, 0.73, -0.16);

    // Red fez + dark tassel
    const fez = makeBox(0.28, 0.16, 0.28, COLORS.playerFez);
    fez.position.set(0, 0.94, 0);
    const tassel = makeBox(0.05, 0.12, 0.05, COLORS.playerDetail);
    tassel.position.set(0.14, 0.94, 0.08);

    this.visual.add(
      leftShoe,
      rightShoe,
      tunic,
      vest,
      head,
      leftEye,
      rightEye,
      fez,
      tassel
    );
  }

  tryHop(direction, isBlockedFn) {
    if (this.isHopping || !(direction in DIR_YAW)) return false;

    this.facingYaw = DIR_YAW[direction];

    const next = getNextGridPos(this.col, this.row, direction);
    if (!canMoveTo(next.col, next.row, this.maxRow)) {
      return false;
    }
    if (isBlockedFn && isBlockedFn(next.col, next.row)) {
      return false;
    }

    this.isHopping = true;
    this.hopElapsed = 0;
    this.startPos.copy(this.mesh.position);

    const worldTarget = gridToWorld(next.col, next.row);
    this.targetPos.set(worldTarget.x, 0, worldTarget.z);

    this.col = next.col;
    this.row = next.row;
    this.maxRow = Math.max(this.maxRow, this.row);
    return true;
  }

  update(dt) {
    const rotAlpha = 1 - Math.exp(-18 * dt);
    this.visual.rotation.y += shortestAngleDiff(this.visual.rotation.y, this.facingYaw) * rotAlpha;

    if (!this.isHopping) return;

    this.hopElapsed += dt;
    const t = Math.min(1, this.hopElapsed / HOP_DURATION);

    this.mesh.position.x = THREE.MathUtils.lerp(this.startPos.x, this.targetPos.x, t);
    this.mesh.position.z = THREE.MathUtils.lerp(this.startPos.z, this.targetPos.z, t);

    const arc = Math.sin(t * Math.PI);
    this.mesh.position.y = arc * HOP_HEIGHT;

    const scaleY = 1 + arc * 0.18;
    const scaleXZ = 1 / Math.sqrt(scaleY);
    this.visual.scale.set(scaleXZ, scaleY, scaleXZ);

    if (t >= 1) {
      this.mesh.position.copy(this.targetPos);
      this.mesh.position.y = 0;
      this.visual.scale.set(1, 1, 1);
      this.isHopping = false;
    }
  }

  squish() {
    this.isHopping = false;
    this.mesh.position.y = 0;
    this.visual.scale.set(1.25, 0.22, 1.25);
  }

  reset() {
    this.col = 0;
    this.row = 0;
    this.maxRow = 0;
    this.isHopping = false;
    this.hopElapsed = 0;
    this.facingYaw = 0;
    this.mesh.visible = true;
    this.mesh.position.set(0, 0, 0);
    this.startPos.set(0, 0, 0);
    this.targetPos.set(0, 0, 0);
    this.visual.rotation.y = 0;
    this.visual.scale.set(1, 1, 1);
  }
}
