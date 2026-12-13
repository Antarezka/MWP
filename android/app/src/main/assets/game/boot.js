// MWP game boot. Runs inside the #mwp-game iframe (game/index.html), started by enterGame() in the app shell
// after the Game Login Gate has verified the player. The app shell supplies:
//   parent.MWPCallNative(name, ...args)   native bridge (Promise)
//   parent.MWPActivePlayerId              verified Player ID
//   parent.MWPSessionRole                 'player' | 'developer'
//   parent.MWPExitGame()                  leave the game and return to the Homepage
// and drives this page through window.MWPGame (back / flush / setSuspended).
import { createMwpStorage } from "./mwp-storage.js";

const P = window.parent !== window ? window.parent : null;
const host = document.getElementById("rpg-host");
const state = { phase: "boot", game: null, storage: null };
let toastTimer = 0;

const call = (...args) => P.MWPCallNative(...args);
const leave = () => { try { P?.MWPExitGame?.(); } catch { /* parent is gone */ } };

function toast(message) {
  let el = document.querySelector(".rpg-toast");
  if (!el) { el = document.createElement("div"); el.className = "rpg-toast"; el.setAttribute("role", "status"); document.body.append(el); }
  el.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 4200);
}

function fail(message) {
  state.phase = "failed";
  host.replaceChildren();
  const box = document.createElement("div"); box.className = "rpg-fail";
  const p = document.createElement("p"); p.textContent = message;
  const b = document.createElement("button"); b.type = "button"; b.textContent = "BACK"; b.addEventListener("click", leave);
  box.append(p, b); host.append(box);
}

/** Resolves true when every pending change has reached the vault. */
async function flush() {
  const s = state.storage;
  if (!s) return true;
  for (let i = 0; i < 3; i++) { if (await s.flush()) return true; }
  return !s.dirty;
}

async function exitGame() { try { await flush(); } catch { /* flush reports its own failures */ } leave(); }

async function start() {
  if (!P || typeof P.MWPCallNative !== "function") return fail("The game opens from inside the MWP app.");
  const playerId = String(P.MWPActivePlayerId || "");
  const role = P.MWPSessionRole === "developer" ? "developer" : "player";
  if (!playerId) return fail("No verified game identity. Return to the Game gate and log in again.");
  let info;
  try { info = await call("gameProfile", playerId); } catch { info = null; }
  if (!info?.ok || !info.profile) return fail("Your game profile could not be read.");
  state.storage = createMwpStorage({ call, playerId, saved: info.profile.gameSave, onError: toast });
  try {
    const { mountGame } = await import("./src/index.js");
    state.game = mountGame(host, {
      identity: { role, displayName: info.profile.ign || "Wanderer", identityRef: playerId },
      storage: state.storage,
      base: "./",
      onExit: exitGame,
    });
    state.phase = "run";
  } catch (error) {
    console.error("game mount failed", error);
    fail("The game files could not be loaded.");
  }
}

window.MWPGame = {
  /** true = the game handled Back (closed a menu, opened the pause / exit prompt); false = nothing to close, leave the game. */
  back() {
    if (state.phase === "boot") return true;
    if (state.phase === "run") { try { return state.game.back() !== false; } catch { return false; } }
    return false;
  },
  flush,
  destroy() { try { state.game?.destroy(); } catch { /* already gone */ } state.game = null; state.storage?.destroy(); },
  setSuspended(on) { try { state.game?.setSuspended(!!on); } catch { /* engine not running */ } },
  fadeOut(ms) { try { state.game?.fadeOut(Math.max(0, Number(ms) || 0) / 1000); } catch { /* nothing playing */ } },
  get phase() { return state.phase; },
};

document.addEventListener("visibilitychange", () => { if (document.hidden) void flush(); window.MWPGame.setSuspended(document.hidden); });
window.addEventListener("pagehide", () => { void flush(); });
void start();
