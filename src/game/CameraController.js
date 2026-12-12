import * as THREE from 'three';
import {
  CAMERA_MIN_HALF_H,
  CAMERA_MIN_HALF_W,
  CAMERA_MOBILE_ZOOM,
  CAMERA_OFFSET,
} from './constants.js';

export class CameraController {
  constructor(width, height) {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -50, 120);
    this.target = new THREE.Vector3(0, 0, -1.5);
    this.resize(width, height);
    this.camera.position.set(
      this.target.x + CAMERA_OFFSET.x,
      CAMERA_OFFSET.y,
      this.target.z + CAMERA_OFFSET.z
    );
    this.camera.lookAt(this.target);
  }

  resize(width, height) {
    const aspect = width / Math.max(1, height);
    const isMobile = aspect < 1 || (width <= 900 && height <= 520);
    const zoom = isMobile ? CAMERA_MOBILE_ZOOM : 1;
    const halfH = Math.max(CAMERA_MIN_HALF_H, CAMERA_MIN_HALF_W / aspect) / zoom;
    const halfW = halfH * aspect;

    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  update(dt, playerPosition, maxRow) {
    const desiredX = playerPosition.x * 0.35;
    const desiredZ = Math.min(playerPosition.z, -maxRow + 2) - 1.5;

    const alpha = 1 - Math.exp(-6 * dt);
    this.target.x += (desiredX - this.target.x) * alpha;
    this.target.z += (desiredZ - this.target.z) * alpha;

    this.camera.position.set(
      this.target.x + CAMERA_OFFSET.x,
      CAMERA_OFFSET.y,
      this.target.z + CAMERA_OFFSET.z
    );
    this.camera.lookAt(this.target);
  }

  reset() {
    this.target.set(0, 0, -1.5);
    this.camera.position.set(
      this.target.x + CAMERA_OFFSET.x,
      CAMERA_OFFSET.y,
      this.target.z + CAMERA_OFFSET.z
    );
    this.camera.lookAt(this.target);
  }
}
