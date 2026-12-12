import './style.css';
import { Game } from './game/Game.js';

const container = document.getElementById('app');
const scoreEl = document.getElementById('hud-score');
const lanesEl = document.getElementById('hud-lanes');

const game = new Game({ container, scoreEl, lanesEl });
game.start();
