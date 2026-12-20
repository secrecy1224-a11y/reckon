// Local-only scoreboard. Storage and the clock are injected, so the board works in
// private mode, under quota errors, and inside tests.

/** Tags that always become `AAA`: common offensive words and their digit look-alikes. */
export const BLOCKED_TAGS = new Set([
  'ASS', 'A55', 'A5S', 'AS5', 'SEX', '5EX', 'S3X', 'CUM', 'FUK', 'FUC', 'FUX', 'FCK', 'FAG', 'F4G',
  'KKK', 'NIG', 'N1G', 'TIT', 'T1T', 'COK', 'C0K', 'DIK', 'D1K', 'CNT', 'HOE', 'SUK', '5UK',
]);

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
  // Storage is the source of truth until a read or write throws; the in-memory copy is
  // only the fallback for when it does. Both are kept for the day they belong to.
  let memory = null;
  let storageOk = true;

  const key = () => {
    const d = now();
    return `reckon:board:${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  };

  // Reads the day's board. Corrupt or foreign data counts as empty; a throwing read
  // returns null so base() can fall back to the in-memory copy.
  const readStorage = (k) => {
    let raw;
    try {
      raw = storage.getItem(k);
    } catch {
      storageOk = false;
      return null;
    }
    if (raw === null || raw === undefined) return [];
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e) => e !== null && typeof e === 'object' &&
      Number.isFinite(e.score) && typeof e.at === 'string');
  };

  const base = () => {
    const day = key();
    if (storageOk) {
      const stored = readStorage(day);
      if (stored !== null) return stored;
    }
    return memory !== null && memory.day === day ? memory.entries : [];
  };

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
      // Only the best `limit` entries are kept, so a long booth day stays small.
      const entries = [...current, entry].sort((a, b) => b.score - a.score).slice(0, limit);
      memory = { day, entries };
      try {
        storage.setItem(key(), JSON.stringify(entries));
      } catch {
        // Private mode or quota: the in-memory copy keeps the board working.
        storageOk = false;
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
        storageOk = false;
      }
      memory = null;
    },
  };
}