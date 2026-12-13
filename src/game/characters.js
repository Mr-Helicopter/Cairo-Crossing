import { PLAYER_HALF_WIDTH } from './constants.js';

export const CHARACTER_STORAGE_KEY = 'cairo_crossing_character';
export const DEFAULT_CHARACTER_ID = 'student';

export const CHARACTER_LIST = [
  {
    id: 'student',
    name: 'Student',
    pro: 'Balanced speed & controls',
    con: 'No special ability',
    hopDurationMultiplier: 1.0,
    hitboxHalfWidth: PLAYER_HALF_WIDTH,
    feluccaPauseSeconds: 0,
    extraVehicleHits: 0,
    hitInvulnSeconds: 0,
  },
  {
    id: 'cat',
    name: 'Street Cat',
    pro: '15% faster hops, smaller hitbox',
    con: 'Pauses 0.3s before jumping onto a felucca',
    hopDurationMultiplier: 0.85,
    hitboxHalfWidth: 0.22,
    feluccaPauseSeconds: 0.3,
    extraVehicleHits: 0,
    hitInvulnSeconds: 0,
  },
  {
    id: 'gas_guy',
    name: 'Gas Cylinder Guy',
    pro: 'Survives 1 vehicle hit (+1s invuln)',
    con: '15% slower hops (trains & water still kill)',
    hopDurationMultiplier: 1.15,
    hitboxHalfWidth: PLAYER_HALF_WIDTH,
    feluccaPauseSeconds: 0,
    extraVehicleHits: 1,
    hitInvulnSeconds: 1.0,
  },
];

export const CHARACTERS = Object.fromEntries(
  CHARACTER_LIST.map((char) => [char.id, char])
);

export const CHARACTER_IDS = CHARACTER_LIST.map((char) => char.id);

export function isValidCharacterId(id) {
  return Boolean(id && Object.prototype.hasOwnProperty.call(CHARACTERS, id));
}

export function getCharacterConfig(id) {
  return isValidCharacterId(id)
    ? CHARACTERS[id]
    : CHARACTERS[DEFAULT_CHARACTER_ID];
}

export function getSavedCharacterId() {
  if (typeof window === 'undefined') return DEFAULT_CHARACTER_ID;
  try {
    const saved = window.localStorage.getItem(CHARACTER_STORAGE_KEY);
    return isValidCharacterId(saved) ? saved : DEFAULT_CHARACTER_ID;
  } catch {
    return DEFAULT_CHARACTER_ID;
  }
}

export function saveCharacterId(id) {
  if (!isValidCharacterId(id)) return DEFAULT_CHARACTER_ID;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CHARACTER_STORAGE_KEY, id);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  return id;
}
