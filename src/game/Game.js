import * as THREE from 'three';
import { CameraController } from './CameraController.js';
import {
  CHARACTER_LIST,
  getCharacterConfig,
  getSavedCharacterId,
  saveCharacterId,
} from './characters.js';
import {
  COIN_CONFIG,
  COLORS,
  IDLE_LIMIT_SECONDS,
  IDLE_WARN_SECONDS,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
} from './constants.js';
import { InputManager, isEditableTarget } from './InputManager.js';
import { LaneManager } from './LaneManager.js';
import {
  getSavedPlayerName,
  renderLeaderboard,
  savePlayerName,
  validatePlayerName,
} from './LeaderboardService.js';
import { Player, getNextGridPos } from './Player.js';
import { checkTrainCollision } from './RailLane.js';
import { findSupportingFelucca } from './RiverLane.js';
import { playCoinSound } from './Sound.js';
import { checkVehicleCollision } from './TrafficLane.js';
import { createConductorMesh, createMicrobusMesh } from './VehicleFactory.js';
import { generateRunId } from './WalletService.js';

export class Game {
  constructor({
    container,
    scoreEl,
    coinsEl,
    lanesEl,
    idleWarnEl,
    gameOverEl,
    gameOverReasonEl,
    gameOverScoreEl,
    gameOverCoinsEl,
    gameOverWalletTotalEl,
    retryBtn,
    changeNameBtn,
    startEl,
    startWalletBalanceEl,
    startWalletPendingEl,
    nameForm,
    nameInput,
    nameErrorEl,
    savedNameRow,
    savedNameText,
    editNameBtn,
    playBtn,
    characterPickerEl,
    startLbTitleEl,
    startLbListEl,
    startLbStatusEl,
    gameOverLbTitleEl,
    gameOverLbListEl,
    gameOverLbStatusEl,
    leaderboardService,
    walletService,
  }) {
    this.container = container;
    this.scoreEl = scoreEl;
    this.coinsEl = coinsEl;
    this.lanesEl = lanesEl;
    this.idleWarnEl = idleWarnEl;
    this.gameOverEl = gameOverEl;
    this.gameOverReasonEl = gameOverReasonEl;
    this.gameOverScoreEl = gameOverScoreEl;
    this.gameOverCoinsEl = gameOverCoinsEl;
    this.gameOverWalletTotalEl = gameOverWalletTotalEl;
    this.retryBtn = retryBtn;
    this.changeNameBtn = changeNameBtn;
    this.startEl = startEl;
    this.startWalletBalanceEl = startWalletBalanceEl;
    this.startWalletPendingEl = startWalletPendingEl;
    this.nameForm = nameForm;
    this.nameInput = nameInput;
    this.nameErrorEl = nameErrorEl;
    this.savedNameRow = savedNameRow;
    this.savedNameText = savedNameText;
    this.editNameBtn = editNameBtn;
    this.playBtn = playBtn;
    this.characterPickerEl = characterPickerEl;
    this.startLbTitleEl = startLbTitleEl;
    this.startLbListEl = startLbListEl;
    this.startLbStatusEl = startLbStatusEl;
    this.gameOverLbTitleEl = gameOverLbTitleEl;
    this.gameOverLbListEl = gameOverLbListEl;
    this.gameOverLbStatusEl = gameOverLbStatusEl;
    this.leaderboardService = leaderboardService ?? null;
    this.walletService = walletService ?? null;
    this.playerName = getSavedPlayerName();
    this.characterId = getSavedCharacterId();
    this.runCoins = 0;
    this.runId = generateRunId();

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
    this.player = new Player(this.characterId);
    this.scene.add(this.player.mesh);

    this.laneManager.ensureLanesAround(this.player.maxRow);
    this.input = new InputManager(this.renderer.domElement);

    this.state = this.startEl ? 'start' : 'playing'; // 'start' | 'playing' | 'conductor_grab' | 'gameover'
    this.elapsed = 0;
    this.hasMoved = false;
    this.idleTime = 0;
    this.conductor = null;
    this.conductorBus = null;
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
      if (isEditableTarget(e.target)) return;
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

    if (this.changeNameBtn) {
      this._onChangeNameClick = () => {
        this.showStartScreen(true);
      };
      this.changeNameBtn.addEventListener('click', this._onChangeNameClick);
    }

    if (this.editNameBtn) {
      this._onEditNameClick = () => {
        this._setNameEditMode(true);
      };
      this.editNameBtn.addEventListener('click', this._onEditNameClick);
    }

    if (this.nameForm) {
      this._onNameSubmit = (e) => {
        e.preventDefault();
        const raw = this.nameInput ? this.nameInput.value : this.playerName;
        const check = validatePlayerName(raw);
        if (!check.valid) {
          if (this.nameErrorEl) {
            this.nameErrorEl.textContent = check.error;
            this.nameErrorEl.classList.remove('hidden');
          }
          return;
        }
        if (this.nameErrorEl) {
          this.nameErrorEl.textContent = '';
          this.nameErrorEl.classList.add('hidden');
        }
        this.startGame(check.trimmed);
      };
      this.nameForm.addEventListener('submit', this._onNameSubmit);
    }

    if (this.characterPickerEl) {
      this._buildCharacterPicker();
    }

    if (this.startEl) {
      this.showStartScreen(false);
    }

    this._updateLeaderboardTitles();
    this._renderWalletSummary();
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
    if (this.coinsEl) {
      this.coinsEl.textContent = String(this.runCoins);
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

  _setNameEditMode(editing) {
    const hasSaved = Boolean(this.playerName);
    const showInput = editing || !hasSaved;
    if (this.nameInput) {
      this.nameInput.classList.toggle('hidden', !showInput);
      if (showInput) {
        this.nameInput.value = this.playerName || '';
        this.nameInput.focus();
      }
    }
    if (this.savedNameRow) {
      this.savedNameRow.classList.toggle('hidden', showInput);
    }
    if (this.savedNameText) {
      this.savedNameText.textContent = this.playerName;
    }
    if (this.nameErrorEl) {
      this.nameErrorEl.textContent = '';
      this.nameErrorEl.classList.add('hidden');
    }
  }

  showStartScreen(forceEdit = false) {
    if (this.gameOverEl) {
      this.gameOverEl.classList.add('hidden');
    }
    if (this.idleWarnEl) {
      this.idleWarnEl.classList.add('hidden');
    }
    this.state = 'start';
    this.input.clear();
    this._setNameEditMode(forceEdit);
    if (this.startEl) {
      this.startEl.classList.remove('hidden');
    }
    this._renderWalletSummary();
    this.refreshLeaderboards();
    this.refreshWallet();
  }

  startGame(name) {
    const saved = savePlayerName(name);
    if (saved) {
      this.playerName = saved;
    }
    if (this.startEl) {
      this.startEl.classList.add('hidden');
    }
    this.restart();
  }

  _buildCharacterPicker() {
    this.characterButtons = [];
    this.characterPickerEl.replaceChildren();

    CHARACTER_LIST.forEach((char, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'char-option';
      btn.setAttribute('role', 'radio');
      btn.dataset.characterId = char.id;

      const nameEl = document.createElement('span');
      nameEl.className = 'char-name';
      nameEl.textContent = char.name;

      const proEl = document.createElement('span');
      proEl.className = 'char-pro';
      proEl.textContent = `+ ${char.pro}`;

      const conEl = document.createElement('span');
      conEl.className = 'char-con';
      conEl.textContent = `- ${char.con}`;

      btn.append(nameEl, proEl, conEl);

      btn.addEventListener('click', () => {
        this.selectCharacter(char.id);
      });

      btn.addEventListener('keydown', (e) => {
        let nextIndex = null;
        if (e.code === 'ArrowDown' || e.code === 'ArrowRight') {
          nextIndex = (index + 1) % CHARACTER_LIST.length;
        } else if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') {
          nextIndex = (index - 1 + CHARACTER_LIST.length) % CHARACTER_LIST.length;
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.selectCharacter(char.id);
          return;
        }
        if (nextIndex !== null) {
          e.preventDefault();
          const nextChar = CHARACTER_LIST[nextIndex];
          this.selectCharacter(nextChar.id);
          this.characterButtons[nextIndex]?.focus();
        }
      });

      this.characterPickerEl.appendChild(btn);
      this.characterButtons.push(btn);
    });

    this._syncCharacterPickerUI();
  }

  _syncCharacterPickerUI() {
    if (!this.characterButtons) return;
    this.characterButtons.forEach((btn) => {
      const selected = btn.dataset.characterId === this.characterId;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
    });
  }

  _updateLeaderboardTitles() {
    const charName = getCharacterConfig(this.characterId).name;
    const title = `Top 10 · ${charName}`;
    if (this.startLbTitleEl) {
      this.startLbTitleEl.textContent = title;
    }
    if (this.gameOverLbTitleEl) {
      this.gameOverLbTitleEl.textContent = title;
    }
  }

  selectCharacter(id) {
    const saved = saveCharacterId(id);
    if (this.characterId === saved && this.player.characterId === saved) {
      this._syncCharacterPickerUI();
      return;
    }
    this.characterId = saved;
    this.player.setCharacter(saved);
    this._syncCharacterPickerUI();
    this._updateLeaderboardTitles();
    this.refreshLeaderboards();
  }

  _renderWalletSummary(summary = null) {
    const info =
      summary ??
      this.walletService?.getDisplayBalance() ?? {
        balance: 0,
        pendingCoins: 0,
        pendingCount: 0,
      };
    if (this.startWalletBalanceEl) {
      this.startWalletBalanceEl.textContent = String(info.balance);
    }
    if (this.startWalletPendingEl) {
      if (info.pendingCoins > 0) {
        this.startWalletPendingEl.textContent = `(+${info.pendingCoins} pending sync)`;
        this.startWalletPendingEl.classList.remove('hidden');
      } else {
        this.startWalletPendingEl.textContent = '';
        this.startWalletPendingEl.classList.add('hidden');
      }
    }
    if (this.gameOverWalletTotalEl) {
      const pendingNote =
        info.pendingCoins > 0 ? ` (+${info.pendingCoins} pending)` : '';
      this.gameOverWalletTotalEl.textContent = `(Total: ${info.balance}${pendingNote})`;
    }
  }

  async refreshWallet() {
    if (!this.walletService) return;
    const res = await this.walletService.fetchBalance();
    this._renderWalletSummary(res);
  }

  async _awardRunCoins(runId, coins) {
    if (!this.walletService) return;
    if (coins > 0) {
      const res = await this.walletService.awardRun(runId, coins);
      this._renderWalletSummary(res);
    } else {
      await this.refreshWallet();
    }
  }

  async refreshLeaderboards() {
    if (!this.leaderboardService) return;
    const res = await this.leaderboardService.fetchLeaderboard(this.characterId);
    renderLeaderboard(this.startLbListEl, this.startLbStatusEl, res);
    renderLeaderboard(this.gameOverLbListEl, this.gameOverLbStatusEl, res);
  }

  async _submitAndRefreshLeaderboard(score) {
    if (!this.leaderboardService) return;
    if (this.gameOverLbStatusEl) {
      this.gameOverLbStatusEl.textContent = 'Saving score...';
      this.gameOverLbStatusEl.classList.remove('hidden');
    }
    if (this.playerName) {
      await this.leaderboardService.submitScore(
        this.playerName,
        score,
        this.characterId
      );
    }
    const res = await this.leaderboardService.fetchLeaderboard(this.characterId);
    renderLeaderboard(this.gameOverLbListEl, this.gameOverLbStatusEl, res);
    renderLeaderboard(this.startLbListEl, this.startLbStatusEl, res);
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
    if (this.gameOverCoinsEl) {
      this.gameOverCoinsEl.textContent = `+${this.runCoins}`;
    }
    this._renderWalletSummary();
    if (this.gameOverEl) {
      this.gameOverEl.classList.remove('hidden');
    }
    this._submitAndRefreshLeaderboard(this.player.maxRow);
    this._awardRunCoins(this.runId, this.runCoins);
  }

  _startConductorGrab() {
    this.state = 'conductor_grab';
    this.input.clear();
    if (this.idleWarnEl) {
      this.idleWarnEl.classList.add('hidden');
    }

    const playerX = this.player.mesh.position.x;
    const playerZ = this.player.mesh.position.z;
    const driveDir = playerX >= 0 ? -1 : 1;
    const busZ = playerZ - 1.05;
    const busLane = this.laneManager.getLane(Math.round(-busZ));
    const busY = busLane?.spec.type === 'road' ? -0.11 : 0;

    this.conductorBus = createMicrobusMesh();
    this.conductorBus.position.set(playerX - driveDir * 12, busY, busZ);
    this.conductorBus.rotation.y = driveDir > 0 ? 0 : Math.PI;
    this.scene.add(this.conductorBus);

    this.conductor = null;
    this.conductorPhase = {
      stage: 'bus_arrive',
      driveDir,
      stopX: playerX,
      busZ,
      busY,
      playerZ,
      busSpeed: 14,
      stageTime: 0,
    };
  }

  _updateConductorGrab(dt) {
    if (!this.conductorBus || !this.conductorPhase) return;

    const p = this.conductorPhase;
    p.stageTime += dt;

    if (p.stage === 'bus_arrive') {
      const dist = (p.stopX - this.conductorBus.position.x) * p.driveDir;
      let speed = p.busSpeed;
      if (dist < 3.5) {
        this.conductorBus.userData.setBraking?.(true);
        speed = Math.max(2.5, (dist / 3.5) * 14);
      }

      this.conductorBus.position.x += p.driveDir * speed * dt;
      const remaining = (p.stopX - this.conductorBus.position.x) * p.driveDir;

      if (remaining <= 0.08) {
        this.conductorBus.position.x = p.stopX;
        this.conductorBus.userData.setBraking?.(true);

        this.conductor = createConductorMesh();
        this.conductor.position.set(p.stopX, p.busY, p.busZ + 0.35);
        this.conductor.rotation.y = 0;
        this.scene.add(this.conductor);

        p.stage = 'conductor_exit';
        p.stageTime = 0;
      }
    } else if (p.stage === 'conductor_exit') {
      if (!this.conductor) return;
      const targetZ = p.playerZ - 0.38;
      this.conductor.position.z += 4.5 * dt;
      this.conductor.position.y =
        p.busY + Math.abs(Math.sin(p.stageTime * 14)) * 0.1;

      if (this.conductor.position.z >= targetZ) {
        this.conductor.position.z = targetZ;
        this.conductor.position.y = 0;
        p.stage = 'conductor_board';
        p.stageTime = 0;
      }
    } else if (p.stage === 'conductor_board') {
      if (!this.conductor) return;
      const doorZ = p.busZ + 0.28;
      this.conductor.position.z -= 4.2 * dt;
      const bob = Math.abs(Math.sin(p.stageTime * 14)) * 0.08;
      this.conductor.position.y = p.busY + bob;
      this.player.mesh.position.z = this.conductor.position.z + 0.36;
      this.player.mesh.position.y = bob;

      if (this.conductor.position.z <= doorZ) {
        this.conductor.visible = false;
        this.player.mesh.visible = false;
        this.conductorBus.userData.setBraking?.(false);
        p.busSpeed = 2.0;
        p.stage = 'bus_depart';
        p.stageTime = 0;
      }
    } else if (p.stage === 'bus_depart') {
      p.busSpeed = Math.min(16, p.busSpeed + 22 * dt);
      this.conductorBus.position.x += p.driveDir * p.busSpeed * dt;

      if (Math.abs(this.conductorBus.position.x - p.stopX) > 11.5) {
        this._triggerGameOver('Grabbed by a microbus conductor!');
      }
    }
  }

  restart() {
    if (this.conductor) {
      this.scene.remove(this.conductor);
      this.conductor = null;
    }
    if (this.conductorBus) {
      this.scene.remove(this.conductorBus);
      this.conductorBus = null;
    }
    this.conductorPhase = null;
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
    this.runCoins = 0;
    this.runId = generateRunId();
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
    this.laneManager.update(dt, this.elapsed, this.player.row);

    if (this.state === 'playing') {
      if (!this.player.isBusy) {
        const nextDir = this.input.dequeue();
        if (nextDir) {
          const curLane = this.laneManager.getLane(this.player.row);
          const nextGrid = getNextGridPos(
            this.player.col,
            this.player.row,
            nextDir
          );
          const targetLane = this.laneManager.getLane(nextGrid.row);
          const hopped = this.player.tryHop(
            nextDir,
            (col, row) => this.laneManager.isBlocked(col, row),
            {
              fromRiver: curLane?.spec.type === 'river',
              toRiver: targetLane?.spec.type === 'river',
            }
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

      // Check lane hazards at the player's current Z row
      const currentRow = Math.round(-this.player.mesh.position.z);
      const gainedCoins = this.laneManager.collectCoinAt(
        currentRow,
        this.player.mesh.position.x
      );
      if (gainedCoins > 0) {
        this.runCoins = Math.min(
          COIN_CONFIG.maxPerRun,
          this.runCoins + gainedCoins
        );
        playCoinSound();
      }

      const lane = this.laneManager.getLane(currentRow);
      if (lane && lane.spec.type === 'road') {
        const hit = checkVehicleCollision(
          this.player.mesh.position.x,
          this.laneManager.getVehiclesAtRow(currentRow),
          this.player.hitboxHalfWidth
        );
        if (hit) {
          if (this.player.isVehicleInvulnerable()) {
            // Invulnerable window after absorbing a hit
          } else if (this.player.canAbsorbVehicleHit()) {
            this.player.absorbVehicleHit();
          } else {
            this.player.squish();
            const labels = {
              microbus: 'Hit by a Cairo microbus!',
              car: 'Hit by a Cairo car!',
              police: 'Hit by a speeding police car!',
              tuktuk: 'Clipped by a zigzagging tuk-tuk!',
              motorbike: 'Struck by a speeding motorbike!',
            };
            this._triggerGameOver(labels[hit.type] ?? 'Hit by traffic!');
          }
        }
      } else if (lane && lane.spec.type === 'rail') {
        if (
          checkTrainCollision(
            this.player.mesh.position.x,
            lane.rail,
            this.player.hitboxHalfWidth
          )
        ) {
          this.player.squish();
          this._triggerGameOver('Struck by a Cairo train!');
        }
      } else if (lane && lane.spec.type === 'river' && !this.player.isHopping) {
        const boat = findSupportingFelucca(
          this.player.mesh.position.x,
          lane.boats
        );
        if (boat) {
          this.player.carryBy(lane.spec.direction * lane.spec.speed * dt);
          this.player.mesh.position.y = 0.14;
          if (
            this.player.mesh.position.x < PLAYABLE_MIN_COL - 0.65 ||
            this.player.mesh.position.x > PLAYABLE_MAX_COL + 0.65
          ) {
            this.player.drown();
            this._triggerGameOver('Swept away down the Nile!');
          }
        } else {
          this.player.drown();
          this._triggerGameOver('Fell into the Nile!');
        }
      } else if (!this.player.isHopping && lane?.spec.type !== 'river') {
        this.player.mesh.position.y = 0;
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
