import * as THREE from 'three';
import { DEFAULT_CHARACTER_ID, getCharacterConfig } from './characters.js';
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
  constructor(characterId = DEFAULT_CHARACTER_ID) {
    this.mesh = new THREE.Group();
    this.visual = new THREE.Group();
    this.mesh.add(this.visual);

    this.modelParts = {};
    this.idleAnimTime = 0;
    this.isDead = false;
    this.pendingHop = null;
    this.vehicleHitsRemaining = 0;
    this.invulnTimer = 0;

    this.col = 0;
    this.row = 0;
    this.maxRow = 0;
    this.isHopping = false;
    this.hopElapsed = 0;
    this.facingYaw = 0;

    this.startPos = new THREE.Vector3(0, 0, 0);
    this.targetPos = new THREE.Vector3(0, 0, 0);

    this.setCharacter(characterId);
  }

  get hitboxHalfWidth() {
    return this.character.hitboxHalfWidth;
  }

  get hopDuration() {
    return HOP_DURATION * this.character.hopDurationMultiplier;
  }

  get isBusy() {
    return this.isHopping || this.pendingHop !== null;
  }

  setCharacter(characterId) {
    this.character = getCharacterConfig(characterId);
    this.characterId = this.character.id;

    while (this.visual.children.length > 0) {
      this.visual.remove(this.visual.children[0]);
    }
    this.modelParts = {};

    if (this.characterId === 'cat') {
      this._buildCatModel();
    } else if (this.characterId === 'gas_guy') {
      this._buildGasGuyModel();
    } else {
      this._buildStudentModel();
    }

    this.vehicleHitsRemaining = this.character.extraVehicleHits;
    this.invulnTimer = 0;
    this.pendingHop = null;
    this.visual.visible = true;
  }

  _buildStudentModel() {
    const leftShoe = makeBox(0.16, 0.1, 0.24, COLORS.playerDetail);
    leftShoe.position.set(-0.12, 0.05, -0.02);
    const rightShoe = makeBox(0.16, 0.1, 0.24, COLORS.playerDetail);
    rightShoe.position.set(0.12, 0.05, -0.02);

    const tunic = makeBox(0.46, 0.44, 0.34, COLORS.playerTunic);
    tunic.position.set(0, 0.32, 0);

    const vest = makeBox(0.49, 0.22, 0.36, COLORS.playerVest);
    vest.position.set(0, 0.42, 0);

    const head = makeBox(0.36, 0.32, 0.32, COLORS.playerSkin);
    head.position.set(0, 0.7, 0);

    const leftEye = makeBox(0.06, 0.06, 0.04, COLORS.playerDetail);
    leftEye.position.set(-0.08, 0.73, -0.16);
    const rightEye = makeBox(0.06, 0.06, 0.04, COLORS.playerDetail);
    rightEye.position.set(0.08, 0.73, -0.16);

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

  _buildCatModel() {
    const furMain = 0xd99b4e;
    const furCream = 0xf4dfb6;
    const furDark = 0x4b3421;
    const nosePink = 0xd97d7d;

    const pawPositions = [
      [-0.1, 0.05, -0.15],
      [0.1, 0.05, -0.15],
      [-0.1, 0.05, 0.14],
      [0.1, 0.05, 0.14],
    ];
    for (const [px, py, pz] of pawPositions) {
      const paw = makeBox(0.08, 0.1, 0.1, furCream);
      paw.position.set(px, py, pz);
      this.visual.add(paw);
    }

    const body = makeBox(0.28, 0.22, 0.4, furMain);
    body.position.set(0, 0.2, 0);
    const chest = makeBox(0.22, 0.16, 0.08, furCream);
    chest.position.set(0, 0.18, -0.18);

    const head = makeBox(0.26, 0.22, 0.24, furMain);
    head.position.set(0, 0.36, -0.14);

    const snout = makeBox(0.12, 0.08, 0.06, furCream);
    snout.position.set(0, 0.31, -0.26);

    const nose = makeBox(0.05, 0.04, 0.03, nosePink);
    nose.position.set(0, 0.33, -0.29);

    const leftEye = makeBox(0.05, 0.05, 0.03, furDark);
    leftEye.position.set(-0.06, 0.38, -0.26);
    const rightEye = makeBox(0.05, 0.05, 0.03, furDark);
    rightEye.position.set(0.06, 0.38, -0.26);

    const leftEar = makeBox(0.07, 0.09, 0.06, furMain);
    leftEar.position.set(-0.08, 0.5, -0.12);
    const rightEar = makeBox(0.07, 0.09, 0.06, furMain);
    rightEar.position.set(0.08, 0.5, -0.12);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.26, 0.18);
    const tailSeg = makeBox(0.07, 0.24, 0.07, furMain);
    tailSeg.position.set(0, 0.11, 0.05);
    tailSeg.rotation.x = -0.35;
    const tailTip = makeBox(0.07, 0.07, 0.07, furCream);
    tailTip.position.set(0, 0.22, 0.09);
    tailPivot.add(tailSeg, tailTip);
    this.modelParts.tail = tailPivot;

    this.visual.add(
      body,
      chest,
      head,
      snout,
      nose,
      leftEye,
      rightEye,
      leftEar,
      rightEar,
      tailPivot
    );
  }

  _buildGasGuyModel() {
    const shirtColor = 0x5c6b73;
    const pantsColor = 0x2f3640;
    const capColor = 0x3b4d5e;
    const cylinderTeal = 0x268596;
    const cylinderCollar = 0xc9cfd4;
    const valveBrass = 0xd9a432;

    const leftBoot = makeBox(0.16, 0.12, 0.24, COLORS.playerDetail);
    leftBoot.position.set(-0.12, 0.06, -0.02);
    const rightBoot = makeBox(0.16, 0.12, 0.24, COLORS.playerDetail);
    rightBoot.position.set(0.12, 0.06, -0.02);

    const pants = makeBox(0.44, 0.22, 0.32, pantsColor);
    pants.position.set(0, 0.21, 0);

    const shirt = makeBox(0.48, 0.34, 0.34, shirtColor);
    shirt.position.set(0, 0.47, 0);

    const head = makeBox(0.34, 0.3, 0.3, COLORS.playerSkin);
    head.position.set(0, 0.78, 0);

    const leftEye = makeBox(0.06, 0.06, 0.04, COLORS.playerDetail);
    leftEye.position.set(-0.08, 0.8, -0.15);
    const rightEye = makeBox(0.06, 0.06, 0.04, COLORS.playerDetail);
    rightEye.position.set(0.08, 0.8, -0.15);

    const cap = makeBox(0.36, 0.11, 0.34, capColor);
    cap.position.set(0, 0.96, 0);
    const brim = makeBox(0.34, 0.05, 0.14, capColor);
    brim.position.set(0, 0.92, -0.19);

    const cylinderGroup = new THREE.Group();
    cylinderGroup.position.set(0.28, 0.66, 0.02);
    const tank = makeBox(0.24, 0.42, 0.24, cylinderTeal);
    const collar = makeBox(0.16, 0.09, 0.16, cylinderCollar);
    collar.position.set(0, 0.24, 0);
    const valve = makeBox(0.06, 0.08, 0.06, valveBrass);
    valve.position.set(0, 0.3, 0);
    cylinderGroup.add(tank, collar, valve);
    this.modelParts.cylinder = cylinderGroup;

    this.visual.add(
      leftBoot,
      rightBoot,
      pants,
      shirt,
      head,
      leftEye,
      rightEye,
      cap,
      brim,
      cylinderGroup
    );
  }

  canAbsorbVehicleHit() {
    return this.vehicleHitsRemaining > 0;
  }

  isVehicleInvulnerable() {
    return this.invulnTimer > 0;
  }

  absorbVehicleHit() {
    if (this.vehicleHitsRemaining <= 0) return false;
    this.vehicleHitsRemaining -= 1;
    this.invulnTimer = this.character.hitInvulnSeconds;
    if (this.modelParts.cylinder) {
      this.modelParts.cylinder.visible = false;
    }
    return true;
  }

  carryBy(dx) {
    this.mesh.position.x += dx;
    this.col = Math.round(this.mesh.position.x / TILE_SIZE);
  }

  _computeHopTarget(direction, options = {}) {
    const { fromRiver = false, toRiver = false } = options;
    const next = getNextGridPos(this.col, this.row, direction);
    let targetCol = next.col;
    let targetX = targetCol * TILE_SIZE;

    if (fromRiver) {
      if (direction === 'left' || direction === 'right') {
        const stepX = direction === 'left' ? -TILE_SIZE : TILE_SIZE;
        targetX = this.mesh.position.x + stepX;
        targetCol = Math.round(targetX / TILE_SIZE);
      } else if (toRiver) {
        targetX = this.mesh.position.x;
        targetCol = Math.round(targetX / TILE_SIZE);
      } else {
        targetCol = Math.max(
          PLAYABLE_MIN_COL,
          Math.min(PLAYABLE_MAX_COL, Math.round(this.mesh.position.x / TILE_SIZE))
        );
        targetX = targetCol * TILE_SIZE;
      }
    }

    return { targetCol, targetRow: next.row, targetX };
  }

  _beginHop(direction, targetCol, targetRow, targetX) {
    this.facingYaw = DIR_YAW[direction];
    this.isHopping = true;
    this.hopElapsed = 0;
    this.startPos.copy(this.mesh.position);

    const worldTarget = gridToWorld(targetCol, targetRow);
    this.targetPos.set(targetX, 0, worldTarget.z);

    this.col = targetCol;
    this.row = targetRow;
    this.maxRow = Math.max(this.maxRow, this.row);
  }

  tryHop(direction, isBlockedFn, options = {}) {
    if (this.isHopping || this.pendingHop || !(direction in DIR_YAW)) return false;

    const { targetCol, targetRow, targetX } = this._computeHopTarget(direction, options);

    if (!canMoveTo(targetCol, targetRow, this.maxRow)) {
      return false;
    }
    if (isBlockedFn && isBlockedFn(targetCol, targetRow)) {
      return false;
    }

    if (options.toRiver && this.character.feluccaPauseSeconds > 0) {
      this.facingYaw = DIR_YAW[direction];
      this.pendingHop = {
        direction,
        isBlockedFn,
        options,
        remaining: this.character.feluccaPauseSeconds,
      };
      return true;
    }

    this._beginHop(direction, targetCol, targetRow, targetX);
    return true;
  }

  update(dt) {
    this.idleAnimTime += dt;

    const rotAlpha = 1 - Math.exp(-18 * dt);
    this.visual.rotation.y += shortestAngleDiff(this.visual.rotation.y, this.facingYaw) * rotAlpha;

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.visual.visible =
        this.invulnTimer <= 0 || Math.floor(this.invulnTimer * 16) % 2 === 0;
    }

    if (this.pendingHop) {
      this.pendingHop.remaining -= dt;
      this.visual.scale.set(1.12, 0.82, 1.12);

      if (this.pendingHop.remaining <= 0) {
        const pending = this.pendingHop;
        this.pendingHop = null;
        const { targetCol, targetRow, targetX } = this._computeHopTarget(
          pending.direction,
          pending.options
        );
        const blocked =
          !canMoveTo(targetCol, targetRow, this.maxRow) ||
          (pending.isBlockedFn && pending.isBlockedFn(targetCol, targetRow));
        if (!blocked) {
          this._beginHop(pending.direction, targetCol, targetRow, targetX);
        } else {
          this.visual.scale.set(1, 1, 1);
        }
      }
      return;
    }

    if (this.isHopping) {
      this.hopElapsed += dt;
      const t = Math.min(1, this.hopElapsed / this.hopDuration);

      this.mesh.position.x = THREE.MathUtils.lerp(this.startPos.x, this.targetPos.x, t);
      this.mesh.position.z = THREE.MathUtils.lerp(this.startPos.z, this.targetPos.z, t);

      const arc = Math.sin(t * Math.PI);
      this.mesh.position.y = arc * HOP_HEIGHT;

      const scaleY = 1 + arc * 0.18;
      const scaleXZ = 1 / Math.sqrt(scaleY);
      this.visual.scale.set(scaleXZ, scaleY, scaleXZ);

      if (this.modelParts.tail) {
        this.modelParts.tail.rotation.z = Math.sin(t * Math.PI * 2) * 0.4;
      }

      if (t >= 1) {
        this.mesh.position.copy(this.targetPos);
        this.mesh.position.y = 0;
        this.visual.scale.set(1, 1, 1);
        this.isHopping = false;
      }
      return;
    }

    if (!this.isDead) {
      const breathe = 1 + Math.sin(this.idleAnimTime * 3.5) * 0.03;
      this.visual.scale.set(1, breathe, 1);
      if (this.modelParts.tail) {
        this.modelParts.tail.rotation.z = Math.sin(this.idleAnimTime * 5.0) * 0.35;
      }
    }
  }

  squish() {
    this.isDead = true;
    this.isHopping = false;
    this.pendingHop = null;
    this.invulnTimer = 0;
    this.visual.visible = true;
    this.mesh.position.y = 0;
    this.visual.scale.set(1.25, 0.22, 1.25);
  }

  drown() {
    this.isDead = true;
    this.isHopping = false;
    this.pendingHop = null;
    this.invulnTimer = 0;
    this.visual.visible = true;
    this.mesh.position.y = -0.35;
    this.visual.rotation.x = 0.45;
  }

  reset() {
    this.col = 0;
    this.row = 0;
    this.maxRow = 0;
    this.isDead = false;
    this.isHopping = false;
    this.hopElapsed = 0;
    this.pendingHop = null;
    this.invulnTimer = 0;
    this.vehicleHitsRemaining = this.character.extraVehicleHits;
    this.facingYaw = 0;
    this.mesh.visible = true;
    this.visual.visible = true;
    if (this.modelParts.cylinder) {
      this.modelParts.cylinder.visible = true;
    }
    this.mesh.position.set(0, 0, 0);
    this.startPos.set(0, 0, 0);
    this.targetPos.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    this.visual.scale.set(1, 1, 1);
  }
}
