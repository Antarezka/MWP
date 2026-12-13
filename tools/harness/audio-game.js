// Game audio engine tests in real Chromium (same decoder + Web Audio as the WebView):  node audio-game.js <assets-dir>
//  A) sample-accurate: the engine's chunk schedule is rendered offline and compared with the song rebuilt from the decoded chunks
//     (start, seek inside a chunk, seek inside an overlap window, chunk joins, loop join)
//  B) real-time AudioContext: playing/ended events, currentTime, crossfade between tracks, loop, SFX + cues, suspend/resume, no console errors
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const assets = path.resolve(process.argv[2] || ''); let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + ' - ' + m); if (!c) bad++; };
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.html': 'text/html' };
const server = http.createServer((q, r) => {
  const f = path.join(assets, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(assets) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

const OFFLINE = async ({ id, from, loop, seconds, maxPasses }) => {
  const { createHub } = await import('/game/src/audio/engine.js');
  const man = await (await fetch('/game/audio/manifest.json')).json(), SR = 48000, tr = man.tracks[id], L = man.chunk, O = man.overlap;
  const dec = new OfflineAudioContext(2, 1, SR), chunks = [];
  for (let i = 0; i < tr.chunks; i++) chunks.push(await dec.decodeAudioData(await (await fetch(`/game/audio/${id}/${String(i).padStart(3, '0')}.ogg`)).arrayBuffer()));
  const ref = [new Float32Array(tr.samples), new Float32Array(tr.samples)];                      // the song rebuilt from the chunk cores
  chunks.forEach((b, i) => { const s0 = Math.round(Math.max(0, i * L - O) * SR), a = Math.round(i * L * SR), z = Math.min(tr.samples, Math.round((i + 1) * L * SR)); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let x = a; x < z; x++) ref[c][x] = d[x - s0]; } });
  const oc = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR);
  const hub = createHub({ ctx: oc, base: '/game/', fetchFn: (u) => fetch(u), ahead: Infinity, maxPasses, getOpts: () => ({ music: 100, sfx: 100 }), setIv: () => 0, clearIv() {}, setTo: () => 0 });
  hub.music.play(id, { from, loop, fade: 0 });
  for (let n = 0; n < 400; n++) { await new Promise((r) => setTimeout(r, 25)); const d = hub._debug(); if (d.cur && d.cur.planner && !d.cur.planner.peek() && !d.cur.pumping) break; }
  const out = await oc.startRendering(), T0 = 0.07, G = 0.9, X = 1.2, D = tr.samples / SR;
  const res = { id, from, loop, maxAbsOutside: 0, rmsSig: 0, rmsErrWin: 0, nWin: 0, maxAbsJoin: 0, silentGap: 0 };
  const inWin = (x) => { const k = Math.round(x / L); return k >= 1 && Math.abs(x - k * L) < O + 0.002; };
  const o0 = out.getChannelData(0), o1 = out.getChannelData(1); let sigE = 0, winE = 0, nSig = 0;
  for (let n = Math.round((T0 + 0.05) * SR); n < out.length - 8; n++) {
    const t = n / SR - T0;                                    // seconds since the session started
    let x = from + t, ex;                                    // expected song position
    if (loop && x >= D) x = X + ((x - D) % (D - X));
    const inLoopJoin = loop && t > D - from - X - 0.002 && t < D - from + 0.002;
    if (x >= D - 0.001 && !loop) break;
    const xi = Math.round(x * SR); if (xi < 0 || xi >= tr.samples) continue;
    const e0 = G * ref[0][xi], e1 = G * ref[1][xi], d0 = o0[n] - e0, d1 = o1[n] - e1;
    if (inLoopJoin) { res.maxAbsJoin = Math.max(res.maxAbsJoin, Math.abs(o0[n])); continue; }
    if (inWin(x) || (t < 0.7 && from > 0 && inWin(from))) { winE += d0 * d0 + d1 * d1; sigE += e0 * e0 + e1 * e1; res.nWin++; }
    else { const m = Math.max(Math.abs(d0), Math.abs(d1)); if (m > res.maxAbsOutside) { res.maxAbsOutside = m; res.at = { t: +t.toFixed(3), x: +x.toFixed(3) }; } nSig += e0 * e0 + e1 * e1; }
  }
  res.rmsErrWindowsDb = sigE > 0 ? 10 * Math.log10(winE / sigE) : -999; res.sigRms = Math.sqrt(nSig / Math.max(1, out.length));
  hub.destroy(); return res;
};

const REALTIME = async () => {
  const { createHub } = await import('/game/src/audio/engine.js'); const log = [], T = (m) => log.push(m);
  const opts = { music: 60, sfx: 80 }; const hub = createHub({ base: '/game/', getOpts: () => opts });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), once = (h, ev, ms) => new Promise((r) => { const t = setTimeout(() => r(false), ms); h.addEventListener(ev, () => { clearTimeout(t); r(true); }, { once: true }); });
  const r = {};
  const ctx = (hub.music.preload('menu'), hub.context()); r.ctxRate = ctx.sampleRate; await ctx.resume().catch(() => {}); r.ctxState = ctx.state;
  const h1 = hub.music.play('menu'); const t0 = performance.now(); r.playing1 = await once(h1, 'playing', 4000); r.startMs = Math.round(performance.now() - t0);
  const c0 = h1.currentTime; await wait(1000); const c1 = h1.currentTime; r.advance1 = +(c1 - c0).toFixed(3); r.paused1 = h1.paused; r.ready1 = h1.readyState;
  hub.music.mood(0.65); await wait(200);
  const h2 = hub.music.play('day', { fade: 0.4 }); r.playing2 = await once(h2, 'playing', 4000); await wait(700); r.h1PausedAfterFade = h1.paused; r.h2Paused = h2.paused;
  const same = hub.music.play('day'); r.sameHandle = same === h2;
  const h3 = hub.music.play('beat5', { loop: false, from: 185.4, fade: 0.1, floor: 0.35, restart: true }); r.playing3 = await once(h3, 'playing', 4000); r.pos3 = +h3.currentTime.toFixed(2); r.ended3 = await once(h3, 'ended', 4000);
  opts.music = 0; hub.music.refresh(); const h0 = hub.music.play('menu'); r.silentPlayReturnsNull = h0 === null;
  opts.music = 60; hub.music.refresh(); await wait(600); r.resumedAfterSliderUp = hub._debug().cur && hub._debug().cur.name === 'menu';
  r.sfx = ['tap', 'tick', 'ok', 'no', 'thud', 'coin'].map((n) => hub.sfx.play(n)); hub.sfx.warm(); await wait(800); r.cueP = hub.sfx.cue('pressure'); r.cueG = hub.sfx.cue('guanghuan'); r.cueX = hub.sfx.cue('nope');
  hub.suspend(true); await wait(150); r.suspended = ctx.state; hub.suspend(false); await wait(250); r.resumed = ctx.state;
  hub.music.stop(0.2); await wait(500); r.stopped = hub._debug().cur === null;
  hub.destroy(); await wait(50); r.closed = ctx.state; return r;
};

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage(); const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(origin + '/game/audio/manifest.json');
  const man = JSON.parse(fs.readFileSync(path.join(assets, 'game/audio/manifest.json'), 'utf8'));
  ok(Object.keys(man.tracks).length === 7 && man.tracks.menu.loop && !man.tracks.beat1.loop && man.alias.beatmap3 === 'beat3' && man.cues.pressure && man.cues.guanghuan, 'manifest lists menu, day, beat1-5, the aliases and both cues');
  const beats = JSON.parse(fs.readFileSync(path.join(assets, 'game/game-data/beats.json'), 'utf8'));
  ok(beats.songs.every((s) => man.tracks[s.id] && Math.abs(man.tracks[s.id].dur - s.dur) < 0.02), 'every beats.json song id has audio of the same duration (<20 ms)');
  const cases = [
    { name: 'start from 0, whole first 60 s', a: { id: 'beat1', from: 0, loop: false, seconds: 62, maxPasses: 1 }, lim: 5e-4 },
    { name: 'seek into the middle of a chunk (from 41.7)', a: { id: 'beat3', from: 41.7, loop: false, seconds: 45, maxPasses: 1 }, lim: 5e-4 },
    { name: 'seek into an overlap window (from 39.9)', a: { id: 'beat2', from: 39.9, loop: false, seconds: 45, maxPasses: 1 }, lim: 5e-4, win: -12 },
    { name: 'loop join menu (2 passes, crossfade then pass 2 intact)', a: { id: 'menu', from: 0, loop: true, seconds: 205, maxPasses: 2 }, lim: 5e-4 },
    { name: 'last chunk to the end of a song (beat4 from 170)', a: { id: 'beat4', from: 170, loop: false, seconds: 18, maxPasses: 1 }, lim: 5e-4 },
  ];
  for (const c of cases) {
    const r = await page.evaluate(OFFLINE, c.a);
    ok(r.maxAbsOutside < c.lim && r.sigRms > 0.01, `${c.name}: max error outside the joins ${r.maxAbsOutside.toExponential(2)} (limit ${c.lim}), signal rms ${r.sigRms.toFixed(3)}`);
    if (r.nWin) ok(r.rmsErrWindowsDb < (c.win ?? -14), `${c.name}: inside overlap windows error ${r.rmsErrWindowsDb.toFixed(1)} dB vs signal (codec noise level, no dip)`);
    if (c.a.loop) ok(r.maxAbsJoin < 0.95, `${c.name}: crossfade never exceeds the single-track peak (${r.maxAbsJoin.toFixed(3)})`);
  }
  const rt = await page.evaluate(REALTIME); console.log(JSON.stringify(rt));
  ok(rt.ctxState === 'running' && rt.playing1, `real-time: AudioContext running (${rt.ctxRate} Hz) and "playing" fired ${rt.startMs} ms after play()`);
  ok(rt.advance1 > 0.85 && rt.advance1 < 1.2 && !rt.paused1 && rt.ready1 === 4, `currentTime advances in real time (${rt.advance1} s per 1 s), paused=false, readyState 4`);
  ok(rt.playing2 && rt.h1PausedAfterFade && !rt.h2Paused && rt.sameHandle, 'track change crossfades: old handle paused, new playing; same loop track returns the same handle');
  ok(rt.playing3 && rt.pos3 > 185.3 && rt.pos3 < 185.9 && rt.ended3, `from=185.4: playing at song position ${rt.pos3}, "ended" fired at the end of a non-loop song`);
  ok(rt.silentPlayReturnsNull && rt.resumedAfterSliderUp, 'Music slider 0 plays nothing (null handle) and music resumes when the slider goes up');
  ok(rt.sfx.every(Boolean) && rt.cueP && rt.cueG && rt.cueX === false, 'all six synth effects play, both story cues play, an unknown cue returns false');
  ok(rt.suspended === 'suspended' && rt.resumed === 'running' && rt.stopped && rt.closed === 'closed', 'suspend/resume, stop(), destroy() close the context');
  ok(errs.length === 0, 'no console errors: ' + JSON.stringify(errs));
  await browser.close(); server.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
