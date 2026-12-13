import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CHARACTER_IDS,
  CHARACTERS,
  DEFAULT_CHARACTER_ID,
  getCharacterConfig,
  isValidCharacterId,
} from '../src/game/characters.js';
import { HOP_DURATION, PLAYER_HALF_WIDTH } from '../src/game/constants.js';
import { LeaderboardService } from '../src/game/LeaderboardService.js';
import { Player } from '../src/game/Player.js';
import { checkTrainCollision } from '../src/game/RailLane.js';
import { findSupportingFelucca } from '../src/game/RiverLane.js';
import { checkVehicleCollision } from '../src/game/TrafficLane.js';

test('character config defines student, cat, and gas_guy with expected stats', () => {
  assert.deepEqual(CHARACTER_IDS, ['student', 'cat', 'gas_guy']);
  assert.equal(isValidCharacterId('student'), true);
  assert.equal(isValidCharacterId('cat'), true);
  assert.equal(isValidCharacterId('gas_guy'), true);
  assert.equal(isValidCharacterId('unknown'), false);

  assert.equal(getCharacterConfig('unknown').id, DEFAULT_CHARACTER_ID);
  assert.equal(CHARACTERS.student.hopDurationMultiplier, 1.0);
  assert.equal(CHARACTERS.student.hitboxHalfWidth, PLAYER_HALF_WIDTH);
  assert.equal(CHARACTERS.cat.hopDurationMultiplier, 0.85);
  assert.ok(CHARACTERS.cat.hitboxHalfWidth < PLAYER_HALF_WIDTH);
  assert.equal(CHARACTERS.cat.feluccaPauseSeconds, 0.3);
  assert.equal(CHARACTERS.gas_guy.hopDurationMultiplier, 1.15);
  assert.equal(CHARACTERS.gas_guy.extraVehicleHits, 1);
  assert.equal(CHARACTERS.gas_guy.hitInvulnSeconds, 1.0);
});

test('Student uses baseline hop duration and standard hitbox against vehicles and trains', () => {
  const player = new Player('student');
  assert.equal(player.hopDuration, HOP_DURATION);
  assert.equal(player.hitboxHalfWidth, PLAYER_HALF_WIDTH);
  assert.equal(player.canAbsorbVehicleHit(), false);

  // Just inside student hitbox, outside cat hitbox
  // microbus halfLen = 1.02; distance = 1.28 -> < 1.02 + 0.3 (1.32), > 1.02 + 0.22 (1.24)
  const vehicles = [{ type: 'microbus', x: 1.28 }];
  assert.ok(checkVehicleCollision(0, vehicles, player.hitboxHalfWidth));

  const rail = { phase: 'passing', prevTrainX: 5.75, trainX: 5.75 };
  // TRAIN_HALF_LENGTH = 5.5 -> 5.5 + 0.3 = 5.8 >= 5.75
  assert.equal(checkTrainCollision(0, rail, player.hitboxHalfWidth), true);
});

test('Street Cat has 15% faster hops, smaller hitbox, and 0.3s pre-felucca pause', () => {
  const cat = new Player('cat');
  assert.ok(Math.abs(cat.hopDuration - HOP_DURATION * 0.85) < 1e-6);

  // Smaller hitbox dodges a microbus at x = 1.28 that hits Student
  const vehicles = [{ type: 'microbus', x: 1.28 }];
  assert.equal(checkVehicleCollision(0, vehicles, cat.hitboxHalfWidth), null);

  // Land hop starts immediately
  const landHop = cat.tryHop('forward', null, { fromRiver: false, toRiver: false });
  assert.equal(landHop, true);
  assert.equal(cat.isHopping, true);
  assert.equal(cat.pendingHop, null);
  cat.update(cat.hopDuration + 0.01);
  assert.equal(cat.isHopping, false);
  assert.equal(cat.row, 1);

  // River hop pauses 0.3s before launching, and carries drift if already on a felucca
  const riverHop = cat.tryHop('forward', null, { fromRiver: true, toRiver: true });
  assert.equal(riverHop, true);
  assert.equal(cat.isBusy, true);
  assert.equal(cat.isHopping, false);
  assert.equal(cat.row, 1);

  // Simulate drifting on a felucca during the 0.3s pause
  cat.update(0.15);
  cat.carryBy(0.4);
  assert.equal(cat.isHopping, false);

  // Finishing the 0.3s pause launches the hop from the drifted X position
  cat.update(0.16);
  assert.equal(cat.pendingHop, null);
  assert.equal(cat.isHopping, true);
  assert.equal(cat.row, 2);
  assert.ok(Math.abs(cat.targetPos.x - 0.4) < 1e-6);

  // Missing felucca in water still kills cat
  assert.equal(findSupportingFelucca(cat.mesh.position.x, []), null);
});

test('Gas Cylinder Guy hops 15% slower, absorbs 1 vehicle hit with 1s invuln, and dies to 2nd hit / trains / water', () => {
  const guy = new Player('gas_guy');
  assert.ok(Math.abs(guy.hopDuration - HOP_DURATION * 1.15) < 1e-6);
  assert.equal(guy.canAbsorbVehicleHit(), true);
  assert.equal(guy.modelParts.cylinder.visible, true);

  // First vehicle hit absorbed: cylinder disappears, 1s invulnerability starts
  const absorbed = guy.absorbVehicleHit();
  assert.equal(absorbed, true);
  assert.equal(guy.canAbsorbVehicleHit(), false);
  assert.equal(guy.isVehicleInvulnerable(), true);
  assert.equal(guy.modelParts.cylinder.visible, false);

  // Invulnerable for 1.0s
  guy.update(0.5);
  assert.equal(guy.isVehicleInvulnerable(), true);
  guy.update(0.55);
  assert.equal(guy.isVehicleInvulnerable(), false);

  // Second vehicle hit cannot be absorbed
  assert.equal(guy.absorbVehicleHit(), false);

  // Reset restores cylinder and shield
  guy.reset();
  assert.equal(guy.canAbsorbVehicleHit(), true);
  assert.equal(guy.modelParts.cylinder.visible, true);

  // Trains and water still kill even with shield intact
  const rail = { phase: 'passing', prevTrainX: 0, trainX: 0 };
  assert.equal(checkTrainCollision(0, rail, guy.hitboxHalfWidth), true);
  assert.equal(findSupportingFelucca(0, []), null);
});

test('LeaderboardService submits and queries per character', async () => {
  const calls = { rpc: [], eqs: [] };

  const mockClient = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'user-1' } } }, error: null }),
    },
    rpc: async (fn, params) => {
      calls.rpc.push({ fn, params });
      return { data: { user_id: 'user-1', ...params }, error: null };
    },
    from: (table) => {
      const chain = {
        _table: table,
        _filters: {},
        select() { return chain; },
        eq(col, val) {
          chain._filters[col] = val;
          calls.eqs.push({ col, val });
          return chain;
        },
        order() { return chain; },
        limit: async () => ({
          data: [{ user_id: 'user-1', character: chain._filters.character, name: 'Ali', best_score: 42 }],
          error: null,
        }),
      };
      return chain;
    },
  };

  const svc = new LeaderboardService({ client: mockClient });

  const sub = await svc.submitScore('Ali', 42, 'cat');
  assert.equal(sub.ok, true);
  assert.deepEqual(calls.rpc[0], {
    fn: 'submit_score',
    params: { p_name: 'Ali', p_score: 42, p_character: 'cat' },
  });

  const invalid = await svc.submitScore('Ali', 42, 'bad_char');
  assert.equal(invalid.ok, false);

  const lb = await svc.fetchLeaderboard('gas_guy');
  assert.equal(lb.ok, true);
  assert.equal(lb.character, 'gas_guy');
  assert.ok(calls.eqs.some((e) => e.col === 'character' && e.val === 'gas_guy'));
});
