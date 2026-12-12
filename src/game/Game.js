import * as THREE from 'three';
import { CameraController } from './CameraController.js';
import { COLORS } from './constants.js';
import { InputManager } from './InputManager.js';
import { LaneManager } from './LaneManager.js';
import { Player } from './Player.js';

export class Game {
  constructor({ container, scoreEl, lanesEl }) {
    this.container = container;
    this.scoreEl = scoreEl;
    this.lanesEl = lanesEl;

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

    this._lastTime = performance.now();
    this._rafId = null;

    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
      this.cameraController.resize(w, h);
    };
    window.addEventListener('resize', this._onResize);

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
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 16;
    this.sunLight.shadow.camera.bottom = -16;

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
    if (!this.player.isHopping) {
      const nextDir = this.input.dequeue();
      if (nextDir) {
        this.player.tryHop(nextDir);
      }
    }

    this.player.update(dt);
    this.laneManager.ensureLanesAround(this.player.maxRow);
    this.cameraController.update(dt, this.player.mesh.position, this.player.maxRow);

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
    this.input.destroy();
    this.renderer.dispose();
  }
}
