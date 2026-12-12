import './style.css';
import { Game } from './game/Game.js';

const game = new Game({
  container: document.getElementById('app'),
  scoreEl: document.getElementById('hud-score'),
  lanesEl: document.getElementById('hud-lanes'),
  idleWarnEl: document.getElementById('idle-warning'),
  gameOverEl: document.getElementById('game-over'),
  gameOverReasonEl: document.getElementById('game-over-reason'),
  gameOverScoreEl: document.getElementById('game-over-score'),
  retryBtn: document.getElementById('retry-btn'),
});

game.start();
