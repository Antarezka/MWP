// Pure scheduling maths for the game BGM streamer (no Web Audio here, so it can be unit-tested in Node).
//
// A track of D seconds is stored as K chunks (tools/audio/make-game-audio.py): chunk i holds [s_i, e_i] with
//   s_i = max(0, i*L - O),  e_i = min(D, (i+1)*L + O)      (L = chunk length, O = overlap on each side)
// so neighbouring chunks share an identical window of 2*O seconds. Playing chunk i+1 from its start at the right moment while chunk i fades out
// linearly over that window (and chunk i+1 fades in) rebuilds the song exactly: the gains sum to 1 over identical audio.
// A looping track joins its end to its start with an equal-power crossfade of `xfade` seconds (different material).
//
// Times returned here are "session time" in seconds: 0 is the moment the first sample of the session is heard.

/** Gain of a fade at progress x (0..1). kind "lin" is for identical audio (chunk joins), "eq" (equal power) for different audio (loop join, track change). */
export function shape(kind, dir, x) {
  x = Math.min(1, Math.max(0, x));
  if (kind === "eq") return dir === "in" ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2);
  return dir === "in" ? x : 1 - x;
}

/** Gain at session time t of a sorted list of fade segments [{dir, kind, at, dur}] (1 before any fade-out, 0 before any fade-in). */
export function levelAt(segs, t) {
  let v = segs.some((s) => s.dir === "in") ? 0 : 1;
  for (const s of segs) {
    if (t >= s.at + s.dur) v = s.dir === "in" ? 1 : 0;
    else { if (t > s.at) v = shape(s.kind, s.dir, (t - s.at) / s.dur); break; }
  }
  return v;
}

/**
 * Lazy piece planner. peek() / advance() walk the pieces in play order:
 *   { pass, index, when, offset, segs }   when = session time to start the chunk buffer, offset = seconds to skip into it, segs = its gain fades.
 * track: { dur, chunks, loop }   cfg: { chunk, overlap }   opts: { from, xfade, maxPasses }
 */
export function createPlanner(track, cfg, { from = 0, xfade = 1.2, maxPasses = Infinity } = {}) {
  const L = cfg.chunk, O = cfg.overlap, D = track.dur, K = track.chunks, X = Math.min(xfade, D / 4);
  const start = (i) => Math.max(0, i * L - O), end = (i) => Math.min(D, (i + 1) * L + O);
  let pass = 0, f = Math.min(Math.max(0, from), Math.max(0, D - 0.05)), passStart = 0, i = Math.min(K - 1, Math.floor(f / L)), first = true, done = false;
  const build = () => {
    const s = start(i), e = end(i), segs = [];
    let when = passStart + s - f, offset = 0;
    if (when < passStart) { offset = passStart - when; when = passStart; }                      // starting inside this chunk (a seek, or the start of a pass)
    if (first && pass > 0) segs.push({ dir: "in", kind: "eq", at: passStart, dur: X });         // loop join: the new pass fades in
    else if (i > 0) segs.push({ dir: "in", kind: "lin", at: passStart + s - f, dur: 2 * O });   // shared window with the previous chunk (may lie before a seek point)
    if (i < K - 1) segs.push({ dir: "out", kind: "lin", at: passStart + e - 2 * O - f, dur: 2 * O });
    else if (track.loop && pass + 1 < maxPasses) segs.push({ dir: "out", kind: "eq", at: passStart + D - f - X, dur: X });
    return { pass, index: i, when, offset, segs, last: i === K - 1 && !(track.loop && pass + 1 < maxPasses) };
  };
  let cur = build();
  return {
    peek: () => (done ? null : cur),
    advance() {
      if (done) return;
      first = false;
      if (i < K - 1) i++;
      else if (track.loop && pass + 1 < maxPasses) { passStart += D - f - X; pass++; f = 0; i = 0; first = true; }
      else { done = true; return; }
      cur = build();
    },
    /** Session time at which the (non-looping) track ends. */
    endTime: () => (track.loop ? Infinity : D - Math.min(Math.max(0, from), D)),
  };
}

/** Song position (seconds) of a session that has been audible for `el` seconds (el < 0 before it starts). */
export function songPosition(track, from, el, xfade = 1.2) {
  const D = track.dur, X = Math.min(xfade, D / 4);
  if (el <= 0) return from;
  const p = from + el;
  if (!track.loop) return Math.min(D, p);
  if (p < D) return p;
  return X + ((p - D) % (D - X));
}
