import * as THREE from 'three';
import {
  COLORS,
  LANES_AHEAD,
  LANES_BEHIND,
  LANE_VISUAL_HALF_WIDTH,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
  TILE_SIZE,
} from './constants.js';

export function computeLaneWindow(maxRow, behind = LANES_BEHIND, ahead = LANES_AHEAD) {
  return {
    minRow: maxRow - behind,
    maxRow: maxRow + ahead,
  };
}

export class LaneManager {
  constructor(scene) {
    this.scene = scene;
    this.activeLanes = new Map();
    this.pool = [];

    const playableWidth = PLAYABLE_MAX_COL - PLAYABLE_MIN_COL + 1;
    const borderWidth = LANE_VISUAL_HALF_WIDTH - playableWidth / 2;
    this._borderCenterOffset = playableWidth / 2 + borderWidth / 2;

    this._playableGeo = new THREE.BoxGeometry(playableWidth, 0.3, TILE_SIZE);
    this._borderGeo = new THREE.BoxGeometry(borderWidth, 0.3, TILE_SIZE);
    this._curbGeo = new THREE.BoxGeometry(0.2, 0.38, TILE_SIZE);
    this._bollardGeo = new THREE.BoxGeometry(0.32, 0.55, 0.32);

    this._pavementMatA = new THREE.MeshLambertMaterial({ color: COLORS.pavementA });
    this._pavementMatB = new THREE.MeshLambertMaterial({ color: COLORS.pavementB });
    this._borderMat = new THREE.MeshLambertMaterial({ color: COLORS.borderSand });
    this._curbMat = new THREE.MeshLambertMaterial({ color: COLORS.curb });
    this._bollardMat = new THREE.MeshLambertMaterial({ color: COLORS.bollard });
  }

  _createLaneGroup() {
    const group = new THREE.Group();

    const playable = new THREE.Mesh(this._playableGeo, this._pavementMatA);
    playable.position.set(0, -0.15, 0);
    playable.receiveShadow = true;

    const leftBorder = new THREE.Mesh(this._borderGeo, this._borderMat);
    leftBorder.position.set(-this._borderCenterOffset, -0.15, 0);
    leftBorder.receiveShadow = true;

    const rightBorder = new THREE.Mesh(this._borderGeo, this._borderMat);
    rightBorder.position.set(this._borderCenterOffset, -0.15, 0);
    rightBorder.receiveShadow = true;

    const leftCurb = new THREE.Mesh(this._curbGeo, this._curbMat);
    leftCurb.position.set(-6.6, -0.11, 0);
    leftCurb.receiveShadow = true;

    const rightCurb = new THREE.Mesh(this._curbGeo, this._curbMat);
    rightCurb.position.set(6.6, -0.11, 0);
    rightCurb.receiveShadow = true;

    const leftBollard = new THREE.Mesh(this._bollardGeo, this._bollardMat);
    leftBollard.position.set(-7.5, 0.275, 0);
    leftBollard.castShadow = true;
    leftBollard.receiveShadow = true;

    const rightBollard = new THREE.Mesh(this._bollardGeo, this._bollardMat);
    rightBollard.position.set(7.5, 0.275, 0);
    rightBollard.castShadow = true;
    rightBollard.receiveShadow = true;

    group.add(
      playable,
      leftBorder,
      rightBorder,
      leftCurb,
      rightCurb,
      leftBollard,
      rightBollard
    );

    group.userData = { playable, leftBollard, rightBollard };
    return group;
  }

  _configureLane(group, row) {
    const { playable, leftBollard, rightBollard } = group.userData;
    const isEven = Math.abs(row) % 2 === 0;
    playable.material = isEven ? this._pavementMatA : this._pavementMatB;

    const showBollards = Math.abs(row) % 3 === 0;
    leftBollard.visible = showBollards;
    rightBollard.visible = showBollards;

    group.position.set(0, 0, -row * TILE_SIZE);
  }

  ensureLanesAround(maxRow) {
    const { minRow, maxRow: topRow } = computeLaneWindow(maxRow);

    for (const [row, group] of this.activeLanes.entries()) {
      if (row < minRow || row > topRow) {
        this.scene.remove(group);
        this.activeLanes.delete(row);
        this.pool.push(group);
      }
    }

    for (let r = minRow; r <= topRow; r += 1) {
      if (this.activeLanes.has(r)) continue;
      const group = this.pool.pop() ?? this._createLaneGroup();
      this._configureLane(group, r);
      this.scene.add(group);
      this.activeLanes.set(r, group);
    }
  }

  get activeCount() {
    return this.activeLanes.size;
  }
}
