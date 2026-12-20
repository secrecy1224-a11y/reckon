// Local-only scoreboard. Storage and the clock are injected, so the board works in
// private mode, under quota errors, and inside tests.

/** Tags that always become `AAA`. */
export const BLOCKED_TAGS = new Set(['ASS', 'SEX']);

const two = (n) => String(n).padStart(2, '0');

/**
 * Cleans a player tag: uppercases, keeps A-Z and 0-9, cuts to 3 characters and pads
 * with `A`. Tags on `BLOCKED_TAGS` become `AAA`.
 * @param {unknown} raw the tag as typed
 * @returns {string} a three-character tag
 */
export function cleanTag(raw) {
  let tag = (raw === null || raw === undefined ? '' : String(raw)).toUpperCase();
  tag = tag.replace(/[^A-Z0-9]/g, '').slice(0, 3);
  while (tag.length < 3) tag += 'A';
  return BLOCKED_TAGS.has(tag) ? 'AAA' : tag;
}

/**
 * Creates a leaderboard stored as JSON under `reckon:board:YYYY-MM-DD` for the local
 * date of `now()`. If storage throws, the board keeps working in memory.
 * @param {{ storage: { getItem: (key: string) => string | null,
 *   setItem: (key: string, value: string) => void, removeItem: (key: string) => void },
 *   now: () => Date, limit?: number }} options
 * @returns {{ add: (game: { tag: unknown, score: number, summary?: unknown, shots?: unknown }) =>
 *   { rank: number | null, entry: { tag: string, score: number, at: string, summary?: unknown,
 *   shots?: unknown } }, top: () => object[], wouldRank: (score: number) => number | null,
 *   clearToday: () => void }}
 */
export function createLeaderboard({ storage, now, limit = 10 }) {
  // Latest known full list for the day it belongs to; only used when storage cannot be
  // trusted, but it is kept up to date either way.
  let memory = null;

  const key = () => {
    const d = now();
    return `reckon:board:${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  };

  // Corrupt or foreign data counts as an empty board and never throws.
  const fromStorage = (k) => {
    let raw;
    try {
      raw = storage.getItem(k);
    } catch {
      return [];
    }
    if (raw === null || raw === undefined) return [];
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e) => e !== null && typeof e === 'object' && typeof e.score === 'number');
  };

  const base = () => (memory !== null && memory.day === key() ? memory.entries : fromStorage(key()));

  const rankOf = (entries, score) => {
    let rank = 1;
    for (const e of entries) {
      // Ties rank below the earlier entries, so every equal score counts against us.
      if (e.score >= score) rank += 1;
    }
    return rank;
  };

  const validScore = (score) => typeof score === 'number' && Number.isFinite(score) && score >= 0;

  return {
    /**
     * Stores a finished game. Returns `{ rank, entry }` with `rank` 1-based or `null`
     * when the score did not make the top `limit`. Bad scores throw a `RangeError`.
     */
    add({ tag, score, summary, shots }) {
      if (!validScore(score)) throw new RangeError(`score must be a finite number >= 0, got ${score}`);
      const day = key();
      const entry = { tag: cleanTag(tag), score, at: now().toISOString(), summary, shots };
      const current = base();
      const rank = rankOf(current, score);
      const entries = [...current, entry];
      entries.sort((a, b) => b.score - a.score);
      memory = { day, entries };
      try {
        storage.setItem(key(), JSON.stringify(entries));
      } catch {
        // Private mode or quota: the in-memory copy keeps the board working.
      }
      return { rank: rank <= limit ? rank : null, entry };
    },

    /** Today's entries, best first, at most `limit` of them. */
    top() {
      const entries = [...base()];
      entries.sort((a, b) => b.score - a.score);
      return entries.slice(0, limit);
    },

    /** The rank `score` would get, or `null` when it would not make the top `limit`. */
    wouldRank(score) {
      if (!validScore(score)) throw new RangeError(`score must be a finite number >= 0, got ${score}`);
      const rank = rankOf(base(), score);
      return rank <= limit ? rank : null;
    },

    /** Removes only today's board. */
    clearToday() {
      try {
        storage.removeItem(key());
      } catch {
        // Storage refuses to remove; forget the in-memory copy instead.
      }
      memory = null;
    },
  };
}