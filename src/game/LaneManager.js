import * as THREE from 'three';
import {
  COIN_CONFIG,
  COLORS,
  LANES_AHEAD,
  LANES_BEHIND,
  LANE_VISUAL_HALF_WIDTH,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
  TILE_SIZE,
} from './constants.js';
import {
  createGeneratorState,
  generateLaneSpec,
  getDifficulty,
} from './LaneGenerator.js';
import { createRailState, updateRailLane } from './RailLane.js';
import { updateRiverBoats } from './RiverLane.js';
import { updateRoadVehicles } from './TrafficLane.js';
import {
  createFeluccaMesh,
  createObstacleMesh,
  createRailSignalMesh,
  createRoadsideBuildingMesh,
  createTrainMesh,
  createVehicleMesh,
} from './VehicleFactory.js';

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
    this.specs = new Map();
    this.genState = createGeneratorState();
    this.highestGeneratedRow = -1;
    this._policeSpawnTimer = 3.5;

    const fullWidth = LANE_VISUAL_HALF_WIDTH * 2;
    const playableWidth = PLAYABLE_MAX_COL - PLAYABLE_MIN_COL + 1;
    const borderWidth = LANE_VISUAL_HALF_WIDTH - playableWidth / 2;
    this._borderCenterOffset = playableWidth / 2 + borderWidth / 2;

    this._playableGeo = new THREE.BoxGeometry(playableWidth, 0.3, TILE_SIZE);
    this._borderGeo = new THREE.BoxGeometry(borderWidth, 0.3, TILE_SIZE);
    this._asphaltGeo = new THREE.BoxGeometry(fullWidth, 0.2, TILE_SIZE);
    this._dashGeo = new THREE.BoxGeometry(0.65, 0.02, 0.08);
    this._curbGeo = new THREE.BoxGeometry(0.24, 0.36, 0.5);
    this._lampPoleGeo = new THREE.BoxGeometry(0.1, 1.85, 0.1);
    this._lampGlowGeo = new THREE.BoxGeometry(0.26, 0.14, 0.18);
    this._waterGeo = new THREE.BoxGeometry(fullWidth, 0.18, TILE_SIZE);
    this._gravelGeo = new THREE.BoxGeometry(fullWidth, 0.2, TILE_SIZE);
    this._sleeperGeo = new THREE.BoxGeometry(0.22, 0.08, 0.72);
    this._railGeo = new THREE.BoxGeometry(fullWidth, 0.06, 0.08);

    this._pavementMatA = new THREE.MeshLambertMaterial({ color: COLORS.pavementA });
    this._pavementMatB = new THREE.MeshLambertMaterial({ color: COLORS.pavementB });
    this._sidewalkEdgeMat = new THREE.MeshLambertMaterial({ color: COLORS.sidewalkEdge });
    this._asphaltMatA = new THREE.MeshLambertMaterial({ color: COLORS.asphaltA });
    this._asphaltMatB = new THREE.MeshLambertMaterial({ color: COLORS.asphaltB });
    this._dashMat = new THREE.MeshLambertMaterial({ color: COLORS.laneDash });
    this._curbWhiteMat = new THREE.MeshLambertMaterial({ color: COLORS.curbWhite });
    this._curbDarkMat = new THREE.MeshLambertMaterial({ color: COLORS.curbDark });
    this._lampPoleMat = new THREE.MeshLambertMaterial({ color: COLORS.lampPole });
    this._lampGlowMat = new THREE.MeshLambertMaterial({
      color: COLORS.lampGlow,
      emissive: 0x554411,
    });
    this._waterMatA = new THREE.MeshLambertMaterial({ color: COLORS.waterA });
    this._waterMatB = new THREE.MeshLambertMaterial({ color: COLORS.waterB });
    this._gravelMatA = new THREE.MeshLambertMaterial({ color: COLORS.gravelA });
    this._gravelMatB = new THREE.MeshLambertMaterial({ color: COLORS.gravelB });
    this._sleeperMat = new THREE.MeshLambertMaterial({ color: COLORS.railSleeper });
    this._railMat = new THREE.MeshLambertMaterial({ color: COLORS.railSteel });

    this._coinDiscGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12);
    this._coinDiscGeo.rotateX(Math.PI / 2);
    this._coinCenterGeo = new THREE.BoxGeometry(0.14, 0.14, 0.1);
    this._coinGoldMat = new THREE.MeshLambertMaterial({
      color: COLORS.coinGold,
      emissive: 0x443004,
    });
    this._coinShineMat = new THREE.MeshLambertMaterial({
      color: COLORS.coinShine,
      emissive: 0x554411,
    });
  }

  _buildLaneCoins(group, spec) {
    const coins = [];
    if (!spec.coinCols || spec.coinCols.length === 0) return coins;
    for (let i = 0; i < spec.coinCols.length; i += 1) {
      const col = spec.coinCols[i];
      const coinMesh = new THREE.Group();
      const disc = new THREE.Mesh(this._coinDiscGeo, this._coinGoldMat);
      disc.castShadow = true;
      const center = new THREE.Mesh(this._coinCenterGeo, this._coinShineMat);
      coinMesh.add(disc, center);

      const x = col * TILE_SIZE;
      coinMesh.position.set(x, 0.32, 0);
      group.add(coinMesh);

      coins.push({
        col,
        x,
        collected: false,
        pickupElapsed: 0,
        phase: Math.abs(spec.row) * 0.7 + i * 1.3,
        mesh: coinMesh,
      });
    }
    return coins;
  }

  _ensureSpec(row) {
    if (row < 0) {
      return { row, type: 'pavement', blockedCols: new Set() };
    }
    while (this.highestGeneratedRow < row) {
      this.highestGeneratedRow += 1;
      const spec = generateLaneSpec(this.highestGeneratedRow, this.genState);
      this.specs.set(this.highestGeneratedRow, spec);
    }
    return this.specs.get(row);
  }

  _buildPavementLane(row, spec) {
    const group = new THREE.Group();
    const isEven = Math.abs(row) % 2 === 0;

    const playable = new THREE.Mesh(
      this._playableGeo,
      isEven ? this._pavementMatA : this._pavementMatB
    );
    playable.position.set(0, -0.15, 0);
    playable.receiveShadow = true;
    group.add(playable);

    const leftBorder = new THREE.Mesh(this._borderGeo, this._sidewalkEdgeMat);
    leftBorder.position.set(-this._borderCenterOffset, -0.15, 0);
    leftBorder.receiveShadow = true;
    group.add(leftBorder);

    const rightBorder = new THREE.Mesh(this._borderGeo, this._sidewalkEdgeMat);
    rightBorder.position.set(this._borderCenterOffset, -0.15, 0);
    rightBorder.receiveShadow = true;
    group.add(rightBorder);

    // Alternating black-and-white painted Cairo curbs
    for (const sideX of [-6.62, 6.62]) {
      const curbA = new THREE.Mesh(this._curbGeo, this._curbWhiteMat);
      curbA.position.set(sideX, -0.1, -0.25);
      curbA.receiveShadow = true;
      group.add(curbA);

      const curbB = new THREE.Mesh(this._curbGeo, this._curbDarkMat);
      curbB.position.set(sideX, -0.1, 0.25);
      curbB.receiveShadow = true;
      group.add(curbB);
    }

    // Playable sidewalk obstacles (potted palms & crates)
    if (spec.blockedCols) {
      for (const col of spec.blockedCols) {
        const obs = createObstacleMesh(Math.abs(row + col));
        obs.position.set(col * TILE_SIZE, 0, 0);
        group.add(obs);
      }
    }

    // Off-bounds Cairo roadside buildings and streetlamps
    if (row >= 0 && row % 3 === 0) {
      const leftBldg = createRoadsideBuildingMesh(row);
      leftBldg.position.set(-10.2, 0, 0);
      leftBldg.rotation.y = Math.PI / 2;
      group.add(leftBldg);

      const rightBldg = createRoadsideBuildingMesh(row + 1);
      rightBldg.position.set(10.4, 0, 0);
      rightBldg.rotation.y = -Math.PI / 2;
      group.add(rightBldg);
    } else if (row >= 0 && row % 3 === 1) {
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(this._lampPoleGeo, this._lampPoleMat);
        pole.position.set(side * 7.6, 0.925, 0);
        pole.castShadow = true;
        group.add(pole);

        const glow = new THREE.Mesh(this._lampGlowGeo, this._lampGlowMat);
        glow.position.set(side * 7.45, 1.88, 0);
        group.add(glow);
      }
    }

    const coins = this._buildLaneCoins(group, spec);
    return { group, spec, vehicles: [], boats: [], rail: null, coins };
  }

  _buildRoadLane(row, spec) {
    const group = new THREE.Group();
    const isEven = Math.abs(row) % 2 === 0;

    const asphalt = new THREE.Mesh(
      this._asphaltGeo,
      isEven ? this._asphaltMatA : this._asphaltMatB
    );
    asphalt.position.set(0, -0.21, 0);
    asphalt.receiveShadow = true;
    group.add(asphalt);

    // Dashed white divider if the next lane ahead is also a road
    const nextSpec = this._ensureSpec(row + 1);
    if (nextSpec.type === 'road') {
      for (let x = -22; x <= 22; x += 2) {
        const dash = new THREE.Mesh(this._dashGeo, this._dashMat);
        dash.position.set(x, -0.105, -0.5);
        dash.receiveShadow = true;
        group.add(dash);
      }
    }

    // Spawn vehicles along the lane
    const vehicles = [];
    const startX = -LANE_VISUAL_HALF_WIDTH - 2 + spec.phaseOffset;
    for (let i = 0; i < spec.count; i += 1) {
      const x = startX + i * spec.spacing;
      const mesh = createVehicleMesh(
        spec.vehicleType,
        Math.abs(row * 7 + i * 3)
      );
      mesh.position.set(x, -0.11, 0);
      mesh.rotation.y = spec.direction > 0 ? 0 : Math.PI;
      group.add(mesh);

      vehicles.push({
        type: spec.vehicleType,
        x,
        currentSpeed: spec.speed,
        isStopped: false,
        stopTimer: 0,
        nextStopCooldown: 1.5 + ((i * 1.7 + row * 0.9) % 3.5),
        zigzagFreq: 3.2 + (i % 2) * 0.7,
        phase: i * 1.9 + row * 0.7,
        zOffset: 0,
        yawOffset: 0,
        laneOffset: 0,
        laneChangeFrom: 0,
        laneChangeTo: 0,
        laneChangeProgress: 1,
        laneChangeDuration: 0.45,
        nextLaneChangeCooldown: 1.0 + ((i * 1.3 + Math.abs(row) * 0.7) % 2.2),
        laneChangeDirPref: (i + Math.abs(row)) % 2 === 0 ? 1 : -1,
        braking: false,
        mesh,
        setBraking: mesh.userData.setBraking ?? null,
      });
    }

    const coins = this._buildLaneCoins(group, spec);
    return { group, spec, vehicles, boats: [], rail: null, coins };
  }

  _buildRiverLane(row, spec) {
    const group = new THREE.Group();
    const isEven = Math.abs(row) % 2 === 0;

    const water = new THREE.Mesh(
      this._waterGeo,
      isEven ? this._waterMatA : this._waterMatB
    );
    water.position.set(0, -0.28, 0);
    water.receiveShadow = true;
    group.add(water);

    const boats = [];
    const startX = -LANE_VISUAL_HALF_WIDTH - 2 + spec.phaseOffset;
    for (let i = 0; i < spec.count; i += 1) {
      const x = startX + i * spec.spacing;
      const mesh = createFeluccaMesh(spec.boatSize);
      mesh.position.set(x, -0.14, 0);
      mesh.rotation.y = spec.direction > 0 ? 0 : Math.PI;
      group.add(mesh);

      boats.push({
        size: spec.boatSize,
        x,
        phase: i * 1.4 + Math.abs(row) * 0.6,
        mesh,
      });
    }

    return { group, spec, vehicles: [], boats, rail: null, coins: [] };
  }

  _buildRailLane(row, spec) {
    const group = new THREE.Group();
    const isEven = Math.abs(row) % 2 === 0;

    const gravel = new THREE.Mesh(
      this._gravelGeo,
      isEven ? this._gravelMatA : this._gravelMatB
    );
    gravel.position.set(0, -0.22, 0);
    gravel.receiveShadow = true;
    group.add(gravel);

    for (let x = -24; x <= 24; x += 0.9) {
      const sleeper = new THREE.Mesh(this._sleeperGeo, this._sleeperMat);
      sleeper.position.set(x, -0.1, 0);
      sleeper.receiveShadow = true;
      group.add(sleeper);
    }

    for (const z of [-0.26, 0.26]) {
      const steel = new THREE.Mesh(this._railGeo, this._railMat);
      steel.position.set(0, -0.04, z);
      steel.receiveShadow = true;
      group.add(steel);
    }

    const leftSignal = createRailSignalMesh();
    leftSignal.position.set(-6.8, 0, 0);
    group.add(leftSignal);

    const rightSignal = createRailSignalMesh();
    rightSignal.position.set(6.8, 0, 0);
    group.add(rightSignal);

    const trainMesh = createTrainMesh();
    trainMesh.position.set(-spec.direction * 36, -0.02, 0);
    trainMesh.rotation.y = spec.direction > 0 ? 0 : Math.PI;
    trainMesh.visible = false;
    group.add(trainMesh);

    const rail = createRailState(spec);
    rail.mesh = trainMesh;
    rail.setWarningLights = (warningOn, blinkState) => {
      leftSignal.userData.setWarningLights?.(warningOn, blinkState);
      rightSignal.userData.setWarningLights?.(warningOn, blinkState);
    };

    const coins = this._buildLaneCoins(group, spec);
    return { group, spec, vehicles: [], boats: [], rail, coins };
  }

  ensureLanesAround(maxRow) {
    const { minRow, maxRow: topRow } = computeLaneWindow(maxRow);

    for (const [row, entry] of this.activeLanes.entries()) {
      if (row < minRow || row > topRow) {
        this.scene.remove(entry.group);
        this.activeLanes.delete(row);
        if (row < minRow - 4) {
          this.specs.delete(row);
        }
      }
    }

    for (let r = minRow; r <= topRow; r += 1) {
      if (this.activeLanes.has(r)) continue;
      const spec = this._ensureSpec(r);
      let entry;
      if (spec.type === 'road') {
        entry = this._buildRoadLane(r, spec);
      } else if (spec.type === 'river') {
        entry = this._buildRiverLane(r, spec);
      } else if (spec.type === 'rail') {
        entry = this._buildRailLane(r, spec);
      } else {
        entry = this._buildPavementLane(r, spec);
      }
      entry.group.position.set(0, 0, -r * TILE_SIZE);
      this.scene.add(entry.group);
      this.activeLanes.set(r, entry);
    }
  }

  _spawnRandomPoliceCar(focusRow) {
    let activePolice = 0;
    const candidates = [];
    const multiLaneCandidates = [];

    for (const [row, entry] of this.activeLanes.entries()) {
      if (entry.spec.type !== 'road') continue;
      for (const v of entry.vehicles) {
        if (v.type === 'police') activePolice += 1;
      }
      if (row >= focusRow && row <= focusRow + 12) {
        candidates.push({ row, entry });
        const hasAdj =
          this.activeLanes.get(row - 1)?.spec.type === 'road' ||
          this.activeLanes.get(row + 1)?.spec.type === 'road';
        if (hasAdj) {
          multiLaneCandidates.push({ row, entry });
        }
      }
    }

    const maxPolice = focusRow > 40 ? 2 : 1;
    if (activePolice >= maxPolice || candidates.length === 0) return;

    const pool = multiLaneCandidates.length > 0 ? multiLaneCandidates : candidates;
    const { row, entry } = pool[Math.floor(Math.random() * pool.length)];

    const mesh = createVehicleMesh('police');
    const startX = -entry.spec.direction * (LANE_VISUAL_HALF_WIDTH + 2);
    mesh.position.set(startX, -0.11, 0);
    mesh.rotation.y = entry.spec.direction > 0 ? 0 : Math.PI;
    entry.group.add(mesh);

    const speed = 9.0 + getDifficulty(row) * 3.0;
    entry.vehicles.push({
      type: 'police',
      x: startX,
      speed,
      currentSpeed: speed,
      isTransient: true,
      phase: Math.random() * 2,
      zOffset: 0,
      yawOffset: 0,
      laneOffset: 0,
      laneChangeFrom: 0,
      laneChangeTo: 0,
      laneChangeProgress: 1,
      laneChangeDuration: 0.26,
      nextLaneChangeCooldown: 0.4,
      laneChangeDirPref: Math.random() < 0.5 ? 1 : -1,
      mesh,
      setSirenPhase: mesh.userData.setSirenPhase ?? null,
    });
  }

  update(dt, elapsed, focusRow = 0) {
    this._policeSpawnTimer -= dt;
    if (this._policeSpawnTimer <= 0) {
      this._spawnRandomPoliceCar(focusRow);
      this._policeSpawnTimer = 5.0 + Math.random() * 5.0;
    }

    for (const [row, entry] of this.activeLanes.entries()) {
      if (entry.spec.type === 'road') {
        updateRoadVehicles(entry.vehicles, entry.spec, dt, elapsed, {
          row,
          getAdjacentRoadLane: (targetRow) => {
            const adj = this.activeLanes.get(targetRow);
            return adj && adj.spec.type === 'road' ? adj : null;
          },
        });
      } else if (entry.spec.type === 'river') {
        updateRiverBoats(entry.boats, entry.spec, dt, elapsed);
      } else if (entry.spec.type === 'rail') {
        updateRailLane(entry.rail, entry.spec, dt, elapsed);
      }

      if (entry.coins && entry.coins.length > 0) {
        for (const coin of entry.coins) {
          if (!coin.mesh) continue;
          if (!coin.collected) {
            coin.mesh.rotation.y = elapsed * 2.8 + coin.phase;
            coin.mesh.position.y = 0.32 + Math.sin(elapsed * 3.4 + coin.phase) * 0.06;
          } else if (coin.mesh.visible) {
            coin.pickupElapsed += dt;
            const t = Math.min(1, coin.pickupElapsed / 0.28);
            coin.mesh.position.y = 0.32 + t * 0.85;
            coin.mesh.rotation.y += dt * 16;
            const s = Math.max(0.01, 1 - t);
            coin.mesh.scale.set(s, s, s);
            if (t >= 1) {
              coin.mesh.visible = false;
            }
          }
        }
      }
    }
  }

  collectCoinAt(row, playerX, pickupRadius = COIN_CONFIG.pickupRadius) {
    const entry = this.activeLanes.get(row);
    if (!entry || !entry.coins || entry.coins.length === 0) return 0;
    for (const coin of entry.coins) {
      if (!coin.collected && Math.abs(playerX - coin.x) <= pickupRadius) {
        coin.collected = true;
        coin.pickupElapsed = 0;
        return COIN_CONFIG.value;
      }
    }
    return 0;
  }

  getVehiclesAtRow(row) {
    const result = [];
    for (let r = row - 1; r <= row + 1; r += 1) {
      const entry = this.activeLanes.get(r);
      if (!entry || entry.spec.type !== 'road') continue;
      for (const v of entry.vehicles) {
        const effectiveRow = r - (v.zOffset ?? 0);
        if (Math.abs(effectiveRow - row) < 0.48) {
          result.push(v);
        }
      }
    }
    return result;
  }

  isBlocked(col, row) {
    const spec = this.specs.get(row);
    if (!spec || spec.type !== 'pavement' || !spec.blockedCols) return false;
    return spec.blockedCols.has(col);
  }

  getLane(row) {
    return this.activeLanes.get(row) ?? null;
  }

  reset() {
    for (const entry of this.activeLanes.values()) {
      this.scene.remove(entry.group);
    }
    this.activeLanes.clear();
    this.specs.clear();
    this.genState = createGeneratorState();
    this.highestGeneratedRow = -1;
    this._policeSpawnTimer = 3.5;
  }

  get activeCount() {
    return this.activeLanes.size;
  }
}
