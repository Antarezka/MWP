// Game save adapter for the MWP WebView.
// The WebView has no localStorage / IndexedDB (domStorageEnabled = false). The game's own storage interface is synchronous
// (getItem / setItem / removeItem), so reads and writes hit an in-memory map and the map is written through to the encrypted
// vault with `saveGameData` — debounced, serialised, and flushed on exit / pause / hide.
//
// Vault shape:  gameSave = { schema:1, ...whatever else the app stored, game:{ v:1, kv:{ "<key>": "<string>", ... } } }
// Only `game` is touched; every other field of gameSave is carried through unchanged.
export const SAVE_SCHEMA = 1;
const DEBOUNCE_MS = 1500;
const SOFT_LIMIT = 6 * 1024 * 1024;   // refuse to push an absurd payload through the bridge (keeps the vault small)

export function createMwpStorage({ call, playerId, saved, onError = () => {}, debounceMs = DEBOUNCE_MS }) {
  const base = saved && typeof saved === "object" ? saved : {};
  const kv = new Map();
  const stored = base.game && base.game.kv && typeof base.game.kv === "object" ? base.game.kv : {};
  for (const [k, v] of Object.entries(stored)) if (typeof v === "string") kv.set(k, v);

  let dirty = false, timer = 0, chain = Promise.resolve(), failed = 0, dead = false;

  const payload = () => JSON.stringify({ ...base, schema: base.schema ?? SAVE_SCHEMA, game: { v: SAVE_SCHEMA, kv: Object.fromEntries(kv) } });

  function push() {
    chain = chain.then(async () => {
      if (!dirty) return true;
      const body = payload();
      if (body.length > SOFT_LIMIT) { onError("The save is too large to store."); return false; }
      dirty = false;   // anything written while this save is in flight sets it again
      try {
        const r = await call("saveGameData", playerId, body);
        if (!r?.ok) throw new Error(r?.message || r?.code || "SAVE_FAILED");
        failed = 0;
        return true;
      } catch (e) {
        dirty = true; failed++;
        onError(failed > 1 ? "Saving keeps failing. Your last progress is not stored yet." : "Could not save. Will retry.");
        return false;
      }
    });
    return chain;
  }

  function schedule() {
    if (dead) return;
    clearTimeout(timer);
    timer = setTimeout(() => { void push(); }, failed ? Math.min(30000, debounceMs * 2 ** failed) : debounceMs);
  }

  const api = {
    getItem: (k) => (kv.has(String(k)) ? kv.get(String(k)) : null),
    setItem: (k, v) => { kv.set(String(k), String(v)); dirty = true; schedule(); },
    removeItem: (k) => { if (kv.delete(String(k))) { dirty = true; schedule(); } },
    /** Writes anything pending now. Resolves true when nothing is left unsaved. */
    flush() { clearTimeout(timer); return push().then(() => !dirty); },
    get dirty() { return dirty; },
    destroy() { dead = true; clearTimeout(timer); },
  };
  return api;
}
