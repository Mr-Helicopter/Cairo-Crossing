import './style.css';
import { Game } from './game/Game.js';
import { LeaderboardService } from './game/LeaderboardService.js';
import { WalletService } from './game/WalletService.js';

const leaderboardService = new LeaderboardService();
const walletService = new WalletService({ leaderboardService });

const game = new Game({
  container: document.getElementById('app'),
  scoreEl: document.getElementById('hud-score'),
  coinsEl: document.getElementById('hud-coins'),
  lanesEl: document.getElementById('hud-lanes'),
  idleWarnEl: document.getElementById('idle-warning'),
  gameOverEl: document.getElementById('game-over'),
  gameOverReasonEl: document.getElementById('game-over-reason'),
  gameOverScoreEl: document.getElementById('game-over-score'),
  gameOverCoinsEl: document.getElementById('game-over-coins'),
  gameOverWalletTotalEl: document.getElementById('game-over-wallet-total'),
  retryBtn: document.getElementById('retry-btn'),
  changeNameBtn: document.getElementById('change-name-btn'),
  startEl: document.getElementById('start-screen'),
  startWalletBalanceEl: document.getElementById('start-wallet-balance'),
  startWalletPendingEl: document.getElementById('start-wallet-pending'),
  nameForm: document.getElementById('name-form'),
  nameInput: document.getElementById('player-name-input'),
  nameErrorEl: document.getElementById('name-error'),
  savedNameRow: document.getElementById('saved-name-row'),
  savedNameText: document.getElementById('saved-name-text'),
  editNameBtn: document.getElementById('edit-name-btn'),
  playBtn: document.getElementById('play-btn'),
  characterPickerEl: document.getElementById('character-picker'),
  startLbTitleEl: document.getElementById('start-leaderboard-title'),
  startLbListEl: document.getElementById('start-leaderboard-list'),
  startLbStatusEl: document.getElementById('start-leaderboard-status'),
  gameOverLbTitleEl: document.getElementById('gameover-leaderboard-title'),
  gameOverLbListEl: document.getElementById('gameover-leaderboard-list'),
  gameOverLbStatusEl: document.getElementById('gameover-leaderboard-status'),
  leaderboardService,
  walletService,
});

game.start();
leaderboardService.ensureSession().then(() => {
  game.refreshLeaderboards();
  game.refreshWallet();
});

window.addEventListener('online', () => {
  game.refreshWallet();
});
