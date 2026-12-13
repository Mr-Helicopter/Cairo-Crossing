import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  COIN_CONFIG,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
} from '../src/game/constants.js';
import { generateLaneCoins } from '../src/game/LaneGenerator.js';
import { LaneManager } from '../src/game/LaneManager.js';
import {
  WALLET_STATE_KEY_PREFIX,
  WalletService,
  generateRunId,
} from '../src/game/WalletService.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
  };
}

test('generateRunId produces valid UUID v4 with randomUUID and with getRandomValues fallback', () => {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  const id1 = generateRunId();
  assert.match(id1, uuidRegex);

  // Simulate non-HTTPS LAN browser where crypto.randomUUID is undefined
  const fallbackId = generateRunId({
    getRandomValues: (arr) => {
      for (let i = 0; i < arr.length; i += 1) arr[i] = (i * 37 + 11) & 0xff;
      return arr;
    },
  });
  assert.match(fallbackId, uuidRegex);
});

test('generateLaneCoins never spawns on unreachable tiles and spawns more often on riskier lanes', () => {
  assert.deepEqual(generateLaneCoins(0, 'pavement', new Set(), () => 0), []);
  assert.deepEqual(generateLaneCoins(5, 'river', new Set(), () => 0), []);

  const blocked = new Set([-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]); // only col 6 open
  for (let i = 0; i < 20; i += 1) {
    const cols = generateLaneCoins(4, 'pavement', blocked, () => 0.01);
    assert.deepEqual(cols, [6]);
  }

  let pavementCount = 0;
  let roadCount = 0;
  let railCount = 0;
  let seed = 1;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 1000; i += 1) {
    const p = generateLaneCoins(5, 'pavement', new Set([0]), rng);
    if (p.length) {
      pavementCount += 1;
      assert.ok(p[0] >= PLAYABLE_MIN_COL && p[0] <= PLAYABLE_MAX_COL && p[0] !== 0);
    }
    if (generateLaneCoins(5, 'road', null, rng).length) roadCount += 1;
    if (generateLaneCoins(5, 'rail', null, rng).length) railCount += 1;
  }

  assert.ok(railCount > roadCount);
  assert.ok(roadCount > pavementCount);
});

test('LaneManager.collectCoinAt awards 1 coin once per coin tile', () => {
  const scene = new THREE.Scene();
  const lm = new LaneManager(scene);
  const group = new THREE.Group();
  const entry = lm._buildPavementLane(4, {
    row: 4,
    type: 'pavement',
    blockedCols: new Set(),
    coinCols: [2],
  });
  lm.activeLanes.set(4, entry);

  assert.equal(lm.collectCoinAt(4, 2), COIN_CONFIG.value);
  assert.equal(lm.collectCoinAt(4, 2), 0);
  assert.equal(lm.collectCoinAt(4, 0), 0);
  void group;
});

test('WalletService queues multiple offline runs by user_id, preserves on cooldown/network errors, and flushes sequentially', async () => {
  const storage = createMemoryStorage();
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const credited = new Map();
  let networkDown = true;
  let forceCooldownOnce = false;
  const rpcCalls = [];

  const mockLeaderboard = {
    userId,
    client: {
      rpc: async (fn, params) => {
        rpcCalls.push({ fn, params, at: Date.now() });
        if (networkDown) {
          throw new Error('Failed to fetch');
        }
        if (credited.has(params.p_run_id)) {
          const bal = [...credited.values()].reduce((a, b) => a + b, 0);
          return { data: [{ balance: bal, awarded: 0, duplicate: true }], error: null };
        }
        if (forceCooldownOnce) {
          forceCooldownOnce = false;
          return { data: null, error: { message: 'Rate limit exceeded' } };
        }
        credited.set(params.p_run_id, params.p_coins);
        const bal = [...credited.values()].reduce((a, b) => a + b, 0);
        return { data: [{ balance: bal, awarded: params.p_coins, duplicate: false }], error: null };
      },
    },
    ensureSession: async () => ({ userId: networkDown ? null : userId, error: networkDown ? 'offline' : null }),
  };

  const wallet = new WalletService({
    leaderboardService: mockLeaderboard,
    storage,
    retrySpacingMs: 25,
  });

  const r1 = generateRunId();
  const r2 = generateRunId();
  const r3 = generateRunId();

  // Queue 3 runs while offline
  await wallet.awardRun(r1, 3);
  await wallet.awardRun(r2, 5);
  await wallet.awardRun(r3, 2);

  // Stored under user_id key, not player name
  const storedKey = `${WALLET_STATE_KEY_PREFIX}${userId}`;
  assert.ok(storage.keys().includes(storedKey));
  assert.equal(wallet.getDisplayBalance().pendingCount, 3);
  assert.equal(wallet.getDisplayBalance().pendingCoins, 10);

  // Come back online, but first call hits cooldown: must NOT delete r1, r2, or r3
  networkDown = false;
  forceCooldownOnce = true;
  const rateRes = await wallet.flushPendingRuns();
  assert.equal(rateRes.ok, false);
  assert.equal(rateRes.rateLimited, true);
  assert.equal(wallet.getDisplayBalance().pendingCount, 3);

  // Flush again: all 3 runs credit sequentially with spacing
  const okRes = await wallet.flushPendingRuns();
  assert.equal(okRes.ok, true);
  assert.equal(okRes.balance, 10);
  assert.equal(okRes.pendingCount, 0);
  assert.equal(credited.get(r1), 3);
  assert.equal(credited.get(r2), 5);
  assert.equal(credited.get(r3), 2);

  // Duplicate retry of r1 returns success and does not double credit
  wallet.queueRun(r1, 3, userId);
  const dupRes = await wallet.flushPendingRuns();
  assert.equal(dupRes.ok, true);
  assert.equal(dupRes.balance, 10);
  assert.equal(dupRes.pendingCount, 0);
});
