import * as THREE from 'three';
import { CameraController } from './CameraController.js';
import {
  COLORS,
  IDLE_LIMIT_SECONDS,
  IDLE_WARN_SECONDS,
} from './constants.js';
import { InputManager } from './InputManager.js';
import { LaneManager } from './LaneManager.js';
import { Player } from './Player.js';
import { checkVehicleCollision } from './TrafficLane.js';
import { createConductorMesh } from './VehicleFactory.js';

export class Game {
  constructor({
    container,
    scoreEl,
    lanesEl,
    idleWarnEl,
    gameOverEl,
    gameOverReasonEl,
    gameOverScoreEl,
    retryBtn,
  }) {
    this.container = container;
    this.scoreEl = scoreEl;
    this.lanesEl = lanesEl;
    this.idleWarnEl = idleWarnEl;
    this.gameOverEl = gameOverEl;
    this.gameOverReasonEl = gameOverReasonEl;
    this.gameOverScoreEl = gameOverScoreEl;
    this.retryBtn = retryBtn;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.sky);
    this.scene.fog = new THREE.Fog(COLORS.sky, 22, 48);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.cameraController = new CameraController(width, height);
    this._setupLights();

    this.laneManager = new LaneManager(this.scene);
    this.player = new Player();
    this.scene.add(this.player.mesh);

    this.laneManager.ensureLanesAround(this.player.maxRow);
    this.input = new InputManager(this.renderer.domElement);

    this.state = 'playing'; // 'playing' | 'conductor_grab' | 'gameover'
    this.elapsed = 0;
    this.hasMoved = false;
    this.idleTime = 0;
    this.conductor = null;
    this.conductorPhase = null;

    this._lastTime = performance.now();
    this._rafId = null;

    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
      this.cameraController.resize(w, h);
    };
    window.addEventListener('resize', this._onResize);

    this._onRetryKey = (e) => {
      if (this.state !== 'gameover') return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR') {
        e.preventDefault();
        this.restart();
      }
    };
    window.addEventListener('keydown', this._onRetryKey);

    if (this.retryBtn) {
      this._onRetryClick = () => {
        if (this.state === 'gameover') {
          this.restart();
        }
      };
      this.retryBtn.addEventListener('click', this._onRetryClick);
    }

    this._updateHud();
  }

  _setupLights() {
    const hemiLight = new THREE.HemisphereLight(
      COLORS.hemiSky,
      COLORS.hemiGround,
      0.75
    );
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(COLORS.sun, 1.05);
    this.sunLight.position.set(10, 18, 8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 50;
    this.sunLight.shadow.camera.left = -18;
    this.sunLight.shadow.camera.right = 18;
    this.sunLight.shadow.camera.top = 18;
    this.sunLight.shadow.camera.bottom = -18;

    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  _updateHud() {
    if (this.scoreEl) {
      this.scoreEl.textContent = String(this.player.maxRow);
    }
    if (this.lanesEl) {
      this.lanesEl.textContent = String(this.laneManager.activeCount);
    }
    if (this.idleWarnEl) {
      const showWarn =
        this.state === 'playing' &&
        this.hasMoved &&
        this.idleTime >= IDLE_WARN_SECONDS;
      this.idleWarnEl.classList.toggle('hidden', !showWarn);
    }
  }

  _triggerGameOver(reason) {
    this.state = 'gameover';
    this.input.clear();
    if (this.idleWarnEl) {
      this.idleWarnEl.classList.add('hidden');
    }
    if (this.gameOverReasonEl) {
      this.gameOverReasonEl.textContent = reason;
    }
    if (this.gameOverScoreEl) {
      this.gameOverScoreEl.textContent = String(this.player.maxRow);
    }
    if (this.gameOverEl) {
      this.gameOverEl.classList.remove('hidden');
    }
  }

  _startConductorGrab() {
    this.state = 'conductor_grab';
    this.input.clear();
    if (this.idleWarnEl) {
      this.idleWarnEl.classList.add('hidden');
    }

    const fromSide = this.player.mesh.position.x >= 0 ? 1 : -1;
    this.conductor = createConductorMesh();
    this.conductor.position.set(
      fromSide * 9.5,
      0,
      this.player.mesh.position.z
    );
    this.conductor.rotation.y = fromSide > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.scene.add(this.conductor);

    this.conductorPhase = {
      stage: 'approach',
      dir: fromSide,
    };
  }

  _updateConductorGrab(dt) {
    if (!this.conductor || !this.conductorPhase) return;

    if (this.conductorPhase.stage === 'approach') {
      const targetX = this.player.mesh.position.x + this.conductorPhase.dir * 0.45;
      const step = -this.conductorPhase.dir * 13 * dt;
      this.conductor.position.x += step;

      if (
        (this.conductorPhase.dir > 0 && this.conductor.position.x <= targetX) ||
        (this.conductorPhase.dir < 0 && this.conductor.position.x >= targetX)
      ) {
        this.conductor.position.x = targetX;
        this.conductorPhase.stage = 'drag';
        this.conductor.rotation.y = this.conductorPhase.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
    } else if (this.conductorPhase.stage === 'drag') {
      const dragSpeed = this.conductorPhase.dir * 11 * dt;
      this.conductor.position.x += dragSpeed;
      this.player.mesh.position.x += dragSpeed;

      if (Math.abs(this.player.mesh.position.x) > 10.5) {
        this._triggerGameOver('Grabbed by a microbus conductor!');
      }
    }
  }

  restart() {
    if (this.conductor) {
      this.scene.remove(this.conductor);
      this.conductor = null;
      this.conductorPhase = null;
    }
    if (this.gameOverEl) {
      this.gameOverEl.classList.add('hidden');
    }

    this.player.reset();
    this.laneManager.reset();
    this.laneManager.ensureLanesAround(0);
    this.cameraController.reset();
    this.input.clear();

    this.state = 'playing';
    this.hasMoved = false;
    this.idleTime = 0;
    this._updateHud();
  }

  start() {
    this._lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - this._lastTime) / 1000, 0.05);
      this._lastTime = now;

      this._step(dt);
      this.renderer.render(this.scene, this.cameraController.camera);
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _step(dt) {
    this.elapsed += dt;
    this.laneManager.update(dt, this.elapsed);

    if (this.state === 'playing') {
      if (!this.player.isHopping) {
        const nextDir = this.input.dequeue();
        if (nextDir) {
          const hopped = this.player.tryHop(nextDir, (col, row) =>
            this.laneManager.isBlocked(col, row)
          );
          if (hopped) {
            this.hasMoved = true;
            this.idleTime = 0;
          }
        }
      }

      this.player.update(dt);
      this.laneManager.ensureLanesAround(this.player.maxRow);
      this.cameraController.update(
        dt,
        this.player.mesh.position,
        this.player.maxRow
      );

      // Check road collision at the player's current Z row
      const currentRow = Math.round(-this.player.mesh.position.z);
      const lane = this.laneManager.getLane(currentRow);
      if (lane && lane.spec.type === 'road') {
        const hit = checkVehicleCollision(
          this.player.mesh.position.x,
          lane.vehicles
        );
        if (hit) {
          this.player.squish();
          const labels = {
            microbus: 'Hit by a Cairo microbus!',
            tuktuk: 'Clipped by a zigzagging tuk-tuk!',
            motorbike: 'Struck by a speeding motorbike!',
          };
          this._triggerGameOver(labels[hit.type] ?? 'Hit by traffic!');
        }
      }

      // Check idle timer once player has started moving
      if (this.state === 'playing' && this.hasMoved) {
        this.idleTime += dt;
        if (this.idleTime >= IDLE_LIMIT_SECONDS) {
          this._startConductorGrab();
        }
      }
    } else if (this.state === 'conductor_grab') {
      this._updateConductorGrab(dt);
    }

    const targetZ = this.cameraController.target.z;
    this.sunLight.target.position.set(0, 0, targetZ);
    this.sunLight.position.set(10, 18, targetZ + 8);
    this.sunLight.target.updateMatrixWorld();

    this._updateHud();
  }

  destroy() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
    }
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onRetryKey);
    if (this.retryBtn && this._onRetryClick) {
      this.retryBtn.removeEventListener('click', this._onRetryClick);
    }
    this.input.destroy();
    this.renderer.dispose();
  }
}
