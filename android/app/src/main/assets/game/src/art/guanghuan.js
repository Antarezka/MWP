// The Guanghuan: the owner's nine realm halos (29 Dec 2026), built by tools/guanghuan/build.py into game-art/guanghuan/.
// The halo floats above the head; its parts are layers (rune circle, orbiting rings that stand on the rune circle, light threads, core,
// dark aura, crown, ground effects).  The golden circles around the body appear only while an Origin is being absorbed.
// Everything is drawn in two passes, "back" behind the hero and "front" in front of him.
const RINGS = { 6: 3, 7: 3, 8: 3, 9: 3 };   // owner, 29 Dec: Emperor, Sovereign and Primordial wear the Ancestor circle with all 3 rings
/** what each realm wears, in draw order within a pass (owner corrections written in the GIF file names) */
const TIERS = [null,
  { base: "initiate" }, { base: "adept" },
  { core: 1 },
  { core: 1, threads: "threads_king" },
  { core: 1, threads: "threads_king", rune: "rune_king" },
  { core: 1, threads: "threads_ancestor", rune: "rune_king" },
  { core: 1, threads: "threads_emperor", rune: "rune_king" },
  { core: 1, threads: "threads_ancestor", rune: "rune_king", ground: "ground_sovereign" },
  { core: 1, threads: "threads_king", rune: "rune_king", ground: "ground_primordial" }];

let assets = null, loading = null;
export function loadGuanghuan() {
  if (loading) return loading;
  const base = new URL("../../game-art/guanghuan/", import.meta.url).href;
  loading = fetch(base + "guanghuan.json").then((r) => r.json()).then(async (m) => {
    const img = {};
    await Promise.all(Object.keys(m.layers).map((k) => new Promise((res) => { const i = new Image(); i.onload = () => { img[k] = i; res(); }; i.onerror = () => res(); i.src = base + k + ".webp"; })));
    return (assets = { m, img });
  }).catch(() => null);
  return loading;
}

/** realm tier worn: the number of Origins absorbed (1..9); an awakened, still empty gateway shows a faint Initiate halo */
export function guanghuanTier(cult) {
  if (!cult?.innate) return null;
  const n = Math.min(9, (cult.slots || []).filter(Boolean).length);
  return n ? { tier: n, alpha: 1 } : { tier: 1, alpha: 0.45 };
}

function layer(c, name, i, x, y, s) {
  const L = assets.m.layers[name], im = assets.img[name]; if (!im) return;
  const k = ((i % L.n) + L.n) % L.n;
  c.drawImage(im, (k % L.cols) * L.w, Math.floor(k / L.cols) * L.h, L.w, L.h, x - L.ox * s, y - L.oy * s, L.w * s, L.h * s);
}

/** rune circle + the standing rings threaded on it, one half (back = far side) */
function orbit(c, t, tier, x, y, s, T, half) {
  const L = assets.m.layers[t.rune], im = assets.img[t.rune]; if (!im) return;
  const back = half === "back", cy = y + L.dy * s, R = L.a * s, ring = assets.m.layers.ring, ri = assets.img.ring, count = RINGS[tier] || 0, near = [];
  for (let j = 0; j < count; j++) {
    const phi = T * 0.7 + j * 2 * Math.PI / count, sin = Math.sin(phi);
    if ((sin < 0) === back) near.push({ x: x + Math.cos(phi) * R * ring.band, y: cy + sin * R * ring.band * L.k, i: ((Math.round(phi / (2 * Math.PI) * ring.n) % ring.n) + ring.n) % ring.n });
  }
  const put = (row) => { for (const p of near) if (ri) c.drawImage(ri, p.i * ring.w, row * ring.h, ring.w, ring.h, p.x - ring.ox * s, p.y - ring.oy * s, ring.w * s, ring.h * s); };
  put(0);   // the part of each ring under the band
  c.save(); c.translate(x, cy); c.beginPath(); c.rect(-R * 1.2, back ? -R : -0.4, R * 2.4, R + 0.4); c.clip();
  c.scale(1, L.k); c.rotate(T * 0.12); c.drawImage(im, -L.w / 2 * s, -L.h / 2 * s, L.w * s, L.h * s); c.restore();
  put(1);   // the part over it
}

/**
 * x, feet = the hero's feet; headTop = y of the top of his head; height = standing body height in world px.
 * w = { tier, alpha } from guanghuanTier; absorb = null or seconds since the absorption was first seen.
 */
export function drawGuanghuan(c, x, feet, headTop, height, w, T, half, flare = 0, absorb = null) {
  if (!assets) { loadGuanghuan(); return; }
  const m = assets.m, s = height / m.dummy.height, y = headTop - m.dummy.head * s, f = Math.floor(T * 10);
  c.save();
  if (absorb != null) {   // the absorption circles rise once (frames 0-9), then keep turning (10-29)
    const i = Math.floor(absorb * 10); layer(c, "absorb_" + half, i < 10 ? i : 10 + ((i - 10) % 20), x, feet, s);
  }
  if (w) {
    const t = TIERS[w.tier]; c.globalAlpha = Math.min(1, w.alpha * (1 + flare * 0.3));
    if (half === "back") {
      if (t.ground) layer(c, t.ground, f, x, feet, s);
      if (t.threads) layer(c, t.threads, f, x, y, s);
    }
    if (t.rune) orbit(c, t, w.tier, x, y, s, T, half);
    if (half === "front") {
      if (t.base) layer(c, t.base, f, x, y, s);
      if (t.core) { layer(c, "core", 0, x, y, s); layer(c, "wisps", f, x, y, s); layer(c, "crown", 0, x, y, s); }
      if (flare > 0) { c.globalCompositeOperation = "lighter"; c.globalAlpha = flare; layer(c, t.base || "core", f, x, y, s); }
    }
  }
  c.restore();
}
