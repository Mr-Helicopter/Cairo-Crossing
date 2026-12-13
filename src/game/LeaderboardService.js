import { createClient } from '@supabase/supabase-js';
import { DEFAULT_CHARACTER_ID, isValidCharacterId } from './characters.js';

export const PLAYER_NAME_STORAGE_KEY = 'cairo_crossing_player_name';
export const PLAYER_NAME_REGEX =
  /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FFA-Za-z0-9 _-]+$/;

export function validatePlayerName(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, trimmed: '', error: 'Please enter your name.' };
  }
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 16) {
    return {
      valid: false,
      trimmed,
      error: 'Name must be 2–16 characters.',
    };
  }
  if (!PLAYER_NAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      trimmed,
      error: 'Use Arabic or English letters, numbers, spaces, - or _.',
    };
  }
  return { valid: true, trimmed, error: null };
}

export function getSavedPlayerName() {
  try {
    const saved = window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
    if (!saved) return '';
    const check = validatePlayerName(saved);
    return check.valid ? check.trimmed : '';
  } catch {
    return '';
  }
}

export function savePlayerName(name) {
  const check = validatePlayerName(name);
  if (!check.valid) return '';
  try {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, check.trimmed);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return check.trimmed;
}

export class LeaderboardService {
  constructor({ url, publishableKey, client } = {}) {
    const resolvedUrl =
      url ??
      (typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_SUPABASE_URL
        : '');
    const resolvedKey =
      publishableKey ??
      (typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
        : '');

    this.userId = null;
    this.client = client ?? null;

    if (!this.client && resolvedUrl && resolvedKey) {
      this.client = createClient(resolvedUrl, resolvedKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      });
    }
  }

  get isConfigured() {
    return this.client !== null;
  }

  async ensureSession() {
    if (!this.client) {
      return { userId: null, error: 'Offline mode (Supabase not configured)' };
    }
    try {
      const { data: sessionData, error: sessionErr } =
        await this.client.auth.getSession();
      if (sessionErr) {
        return { userId: null, error: sessionErr.message };
      }
      if (sessionData?.session?.user?.id) {
        this.userId = sessionData.session.user.id;
        return { userId: this.userId, error: null };
      }

      const { data: anonData, error: anonErr } =
        await this.client.auth.signInAnonymously();
      if (anonErr) {
        return { userId: null, error: anonErr.message };
      }
      this.userId = anonData?.user?.id ?? anonData?.session?.user?.id ?? null;
      return { userId: this.userId, error: null };
    } catch (err) {
      return { userId: null, error: err?.message ?? 'Supabase unreachable' };
    }
  }

  async submitScore(name, score, character = DEFAULT_CHARACTER_ID) {
    const check = validatePlayerName(name);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
    if (!isValidCharacterId(character)) {
      return { ok: false, error: 'Invalid character.' };
    }
    if (!this.client) {
      return { ok: false, offline: true, error: 'Offline mode' };
    }

    const sessionRes = await this.ensureSession();
    if (!sessionRes.userId) {
      return {
        ok: false,
        offline: true,
        error: sessionRes.error ?? 'Could not sign in',
      };
    }

    try {
      const safeScore = Math.max(0, Math.min(100000, Math.floor(score)));
      const { data, error } = await this.client.rpc('submit_score', {
        p_name: check.trimmed,
        p_score: safeScore,
        p_character: character,
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      return { ok: true, row: data };
    } catch (err) {
      return {
        ok: false,
        offline: true,
        error: err?.message ?? 'Supabase unreachable',
      };
    }
  }

  async fetchLeaderboard(character = DEFAULT_CHARACTER_ID) {
    const safeChar = isValidCharacterId(character)
      ? character
      : DEFAULT_CHARACTER_ID;

    if (!this.client) {
      return {
        ok: false,
        character: safeChar,
        top: [],
        currentUserId: null,
        currentPlayer: null,
        error: 'Offline mode',
      };
    }

    try {
      const { data: top, error } = await this.client
        .from('scores')
        .select('user_id, character, name, best_score, updated_at')
        .eq('character', safeChar)
        .order('best_score', { ascending: false })
        .order('updated_at', { ascending: true })
        .limit(10);

      if (error) {
        return {
          ok: false,
          character: safeChar,
          top: [],
          currentUserId: this.userId,
          currentPlayer: null,
          error: error.message,
        };
      }

      const rows = top ?? [];
      let currentPlayer = null;

      if (
        this.userId &&
        !rows.some((entry) => entry.user_id === this.userId)
      ) {
        const { data: myRow, error: myErr } = await this.client
          .from('scores')
          .select('user_id, character, name, best_score, updated_at')
          .eq('user_id', this.userId)
          .eq('character', safeChar)
          .maybeSingle();

        if (!myErr && myRow) {
          const { count, error: countErr } = await this.client
            .from('scores')
            .select('user_id', { count: 'exact', head: true })
            .eq('character', safeChar)
            .or(
              `best_score.gt.${myRow.best_score},and(best_score.eq.${myRow.best_score},updated_at.lt.${myRow.updated_at})`
            );

          if (!countErr) {
            currentPlayer = {
              ...myRow,
              rank: (count ?? 0) + 1,
            };
          }
        }
      }

      return {
        ok: true,
        character: safeChar,
        top: rows,
        currentUserId: this.userId,
        currentPlayer,
        error: null,
      };
    } catch (err) {
      return {
        ok: false,
        character: safeChar,
        top: [],
        currentUserId: this.userId,
        currentPlayer: null,
        error: err?.message ?? 'Leaderboard unavailable',
      };
    }
  }
}

function createLeaderboardRowEl(rank, name, score, isCurrent) {
  const li = document.createElement('li');
  li.className = isCurrent ? 'lb-row is-current' : 'lb-row';

  const rankSpan = document.createElement('span');
  rankSpan.className = 'lb-rank';
  rankSpan.textContent = `#${rank}`;

  const nameSpan = document.createElement('span');
  nameSpan.className = 'lb-name';
  nameSpan.setAttribute('dir', 'auto');
  nameSpan.textContent = name;

  const scoreSpan = document.createElement('span');
  scoreSpan.className = 'lb-score';
  scoreSpan.textContent = String(score);

  li.append(rankSpan, nameSpan, scoreSpan);
  return li;
}

export function renderLeaderboard(listEl, statusEl, result) {
  if (!listEl) return;
  listEl.replaceChildren();

  if (!result || !result.ok) {
    if (statusEl) {
      statusEl.textContent = result?.error
        ? `Leaderboard offline (${result.error})`
        : 'Leaderboard unavailable';
      statusEl.classList.remove('hidden');
    }
    return;
  }

  if (result.top.length === 0) {
    if (statusEl) {
      statusEl.textContent = 'No scores yet — be the first!';
      statusEl.classList.remove('hidden');
    }
    return;
  }

  if (statusEl) {
    statusEl.textContent = '';
    statusEl.classList.add('hidden');
  }

  result.top.forEach((entry, index) => {
    const isCurrent =
      Boolean(result.currentUserId) && entry.user_id === result.currentUserId;
    listEl.appendChild(
      createLeaderboardRowEl(
        index + 1,
        entry.name,
        entry.best_score,
        isCurrent
      )
    );
  });

  if (result.currentPlayer) {
    const sep = document.createElement('li');
    sep.className = 'lb-separator';
    sep.textContent = '•••';
    listEl.appendChild(sep);

    listEl.appendChild(
      createLeaderboardRowEl(
        result.currentPlayer.rank,
        result.currentPlayer.name,
        result.currentPlayer.best_score,
        true
      )
    );
  }
}
