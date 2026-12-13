import { COIN_CONFIG } from './constants.js';

export const WALLET_STATE_KEY_PREFIX = 'cairo_crossing_wallet_v1_';
const UNASSIGNED_KEY = `${WALLET_STATE_KEY_PREFIX}unassigned`;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function generateRunId(cryptoObj = globalThis.crypto) {
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoObj.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getDefaultStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPermanentValidationError(message = '') {
  const m = String(message).toLowerCase();
  return (
    m.includes('coins out of valid range') ||
    m.includes('run id is required') ||
    m.includes('invalid input syntax for type uuid')
  );
}

export class WalletService {
  constructor({
    leaderboardService = null,
    client = null,
    storage = null,
    retrySpacingMs = 2200,
  } = {}) {
    this.leaderboardService = leaderboardService;
    this._clientOverride = client;
    this.storage = storage ?? getDefaultStorage();
    this.retrySpacingMs = retrySpacingMs;
    this._flushPromise = null;
  }

  get client() {
    return this._clientOverride ?? this.leaderboardService?.client ?? null;
  }

  get userId() {
    return this.leaderboardService?.userId ?? null;
  }

  _storageKey(userId) {
    return userId ? `${WALLET_STATE_KEY_PREFIX}${userId}` : UNASSIGNED_KEY;
  }

  getLocalState(userId = this.userId) {
    if (!this.storage) {
      return { balance: 0, pendingRuns: [] };
    }
    try {
      const raw = this.storage.getItem(this._storageKey(userId));
      if (!raw) return { balance: 0, pendingRuns: [] };
      const parsed = JSON.parse(raw);
      const balance = Number.isFinite(parsed?.balance)
        ? Math.max(0, Math.floor(parsed.balance))
        : 0;
      const pendingRuns = Array.isArray(parsed?.pendingRuns)
        ? parsed.pendingRuns.filter(
            (r) =>
              r &&
              typeof r.runId === 'string' &&
              UUID_REGEX.test(r.runId) &&
              Number.isFinite(r.coins) &&
              r.coins > 0
          )
        : [];
      return { balance, pendingRuns };
    } catch {
      return { balance: 0, pendingRuns: [] };
    }
  }

  _saveLocalState(userId, state) {
    if (!this.storage) return;
    try {
      this.storage.setItem(
        this._storageKey(userId),
        JSON.stringify({
          balance: Math.max(0, Math.floor(state.balance || 0)),
          pendingRuns: state.pendingRuns || [],
        })
      );
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  _migrateUnassignedRuns(userId) {
    if (!this.storage || !userId) return;
    const unassigned = this.getLocalState(null);
    if (unassigned.pendingRuns.length === 0) return;

    const target = this.getLocalState(userId);
    const seen = new Set(target.pendingRuns.map((r) => r.runId));
    for (const run of unassigned.pendingRuns) {
      if (!seen.has(run.runId)) {
        target.pendingRuns.push(run);
        seen.add(run.runId);
      }
    }
    this._saveLocalState(userId, target);
    try {
      this.storage.removeItem(UNASSIGNED_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  getDisplayBalance(userId = this.userId) {
    const state = this.getLocalState(userId);
    const unassigned = userId ? this.getLocalState(null) : { pendingRuns: [] };
    const allPending = [...state.pendingRuns, ...unassigned.pendingRuns];
    const pendingCoins = allPending.reduce((sum, r) => sum + r.coins, 0);
    return {
      balance: state.balance,
      pendingCoins,
      pendingCount: allPending.length,
    };
  }

  queueRun(runId, coins, userId = this.userId) {
    const safeCoins = Math.floor(Number(coins));
    if (!runId || !UUID_REGEX.test(runId) || !Number.isFinite(safeCoins) || safeCoins <= 0) {
      return false;
    }
    const clamped = Math.min(COIN_CONFIG.maxPerRun, safeCoins);
    const state = this.getLocalState(userId);
    if (!state.pendingRuns.some((r) => r.runId === runId)) {
      state.pendingRuns.push({ runId, coins: clamped });
      this._saveLocalState(userId, state);
    }
    return true;
  }

  async _ensureUser() {
    if (this.leaderboardService) {
      const res = await this.leaderboardService.ensureSession();
      return res.userId ?? null;
    }
    if (!this.client) return null;
    try {
      const { data } = await this.client.auth.getSession();
      return data?.session?.user?.id ?? null;
    } catch {
      return null;
    }
  }

  async flushPendingRuns() {
    if (this._flushPromise) {
      return this._flushPromise;
    }
    this._flushPromise = this._doFlushPendingRuns().finally(() => {
      this._flushPromise = null;
    });
    return this._flushPromise;
  }

  async _doFlushPendingRuns() {
    if (!this.client) {
      return { ok: false, offline: true, ...this.getDisplayBalance() };
    }

    const userId = await this._ensureUser();
    if (!userId) {
      return { ok: false, offline: true, ...this.getDisplayBalance(null) };
    }

    this._migrateUnassignedRuns(userId);
    let state = this.getLocalState(userId);
    const snapshot = [...state.pendingRuns];
    let needSpacing = false;

    for (const run of snapshot) {
      if (needSpacing && this.retrySpacingMs > 0) {
        await sleep(this.retrySpacingMs);
      }

      try {
        const { data, error } = await this.client.rpc('award_coins', {
          p_run_id: run.runId,
          p_coins: run.coins,
        });

        if (error) {
          if (isPermanentValidationError(error.message)) {
            state = this.getLocalState(userId);
            state.pendingRuns = state.pendingRuns.filter((r) => r.runId !== run.runId);
            this._saveLocalState(userId, state);
            needSpacing = false;
            continue;
          }
          // Cooldown ("Rate limit exceeded") or transient error: KEEP the pending run
          return {
            ok: false,
            rateLimited: String(error.message).toLowerCase().includes('rate limit'),
            error: error.message,
            ...this.getDisplayBalance(userId),
          };
        }

        const row = Array.isArray(data) ? data[0] : data;
        state = this.getLocalState(userId);
        if (row && Number.isFinite(row.balance)) {
          state.balance = row.balance;
        }
        state.pendingRuns = state.pendingRuns.filter((r) => r.runId !== run.runId);
        this._saveLocalState(userId, state);

        needSpacing = !row?.duplicate;
      } catch (err) {
        // Network / unreachable error: KEEP the pending run
        return {
          ok: false,
          offline: true,
          error: err?.message ?? 'Supabase unreachable',
          ...this.getDisplayBalance(userId),
        };
      }
    }

    return { ok: true, ...this.getDisplayBalance(userId) };
  }

  async fetchBalance() {
    if (!this.client) {
      return { ok: false, offline: true, ...this.getDisplayBalance() };
    }

    const userId = await this._ensureUser();
    if (!userId) {
      return { ok: false, offline: true, ...this.getDisplayBalance(null) };
    }

    this._migrateUnassignedRuns(userId);
    const flushRes = await this.flushPendingRuns();

    try {
      const { data, error } = await this.client
        .from('wallets')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        return {
          ok: false,
          error: error.message,
          ...this.getDisplayBalance(userId),
        };
      }

      const state = this.getLocalState(userId);
      if (data && Number.isFinite(data.balance)) {
        state.balance = data.balance;
        this._saveLocalState(userId, state);
      }

      return {
        ok: flushRes.ok,
        ...this.getDisplayBalance(userId),
      };
    } catch (err) {
      return {
        ok: false,
        offline: true,
        error: err?.message ?? 'Wallet unavailable',
        ...this.getDisplayBalance(userId),
      };
    }
  }

  async awardRun(runId, coins) {
    this.queueRun(runId, coins, this.userId);
    const res = await this.flushPendingRuns();
    return res;
  }
}
