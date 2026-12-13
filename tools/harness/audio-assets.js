// Node-only checks for the game audio (runs in CI, no browser needed):  node audio-assets.js <assets-dir>
//  - audio/manifest.json matches the chunk files on disk (Ogg Vorbis), every beats.json song has audio of the same length
//  - plan.js invariants: chunk joins sum to exactly 1 (linear, identical audio), the loop join is equal-power, the timeline is continuous for any seek
//  - the game code carries no CRIWARE bridge and none of the APIs the app WebView/CSP forbids (<audio>, workers, blob URLs)
const fs = require('fs'), path = require('path');
const assets = path.resolve(process.argv[2] || ''); let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const game = path.join(assets, 'game'), audio = path.join(game, 'audio');
(async () => {
  const man = JSON.parse(fs.readFileSync(path.join(audio, 'manifest.json'), 'utf8'));
  const beats = JSON.parse(fs.readFileSync(path.join(game, 'game-data', 'beats.json'), 'utf8'));
  let bytes = 0, files = true, headers = true, counts = true;
  for (const [id, t] of Object.entries(man.tracks)) {
    const dir = path.join(audio, id), list = fs.readdirSync(dir).sort();
    counts = counts && list.length === t.chunks && t.chunks === Math.ceil(t.samples / (man.chunk * man.rate)) && list.every((f, i) => f === String(i).padStart(3, '0') + '.ogg');
    for (const f of list) { const b = fs.readFileSync(path.join(dir, f)); bytes += b.length; headers = headers && b.toString('latin1', 0, 4) === 'OggS' && b.includes('vorbis'); }
  }
  for (const c of Object.values(man.cues)) { const f = path.join(audio, c.file); files = files && fs.existsSync(f); if (files) bytes += fs.statSync(f).size; }
  ok(counts, 'manifest chunk counts match the files on disk (000.ogg ... NNN.ogg, no gaps, no extras)');
  ok(headers && files, 'every chunk is Ogg Vorbis and both cues exist');
  ok(bytes < 24 * 1048576, `audio payload ${(bytes / 1048576).toFixed(1)} MB (< 24 MB)`);
  ok(beats.songs.every((s) => man.tracks[s.id] && Math.abs(man.tracks[s.id].samples / man.rate - s.dur) < 0.02), 'every beats.json song has audio of the same duration (< 20 ms)');
  ok(Object.values(man.alias).every((a) => man.tracks[a]), 'aliases point at real tracks');

  const { createPlanner, levelAt } = await import(require('url').pathToFileURL(path.join(game, 'src', 'audio', 'plan.js')).href);
  let join = true, eq = true, line = true, worst = 0;
  for (const [id, t0] of Object.entries(man.tracks)) {
    const t = { dur: t0.samples / man.rate, chunks: t0.chunks, loop: t0.loop };
    for (const from of [0, 0.2, 19.9, 20.0, 39.8, 41.7, 60.3, Math.max(0, t.dur - 3)]) {
      const p = createPlanner(t, man, { from, maxPasses: t.loop ? 3 : 1 }), ps = []; for (let k = 0; p.peek() && k < 60; k++) { ps.push(p.peek()); p.advance(); }
      let passStart = null;
      for (let k = 0; k < ps.length; k++) {
        const a = ps[k], s = Math.max(0, a.index * man.chunk - man.overlap);
        const pass0 = a.pass === 0, shift = s + a.offset - a.when;                       // song position minus session time
        if (pass0) line = line && Math.abs(shift - Math.min(Math.max(0, from), t.dur - 0.05)) < 1e-6;
        const n = ps[k + 1]; if (!n || n.pass !== a.pass) continue;                     // chunk join inside one pass
        const w0 = n.segs.find((g) => g.dir === 'in'), w1 = a.segs.find((g) => g.dir === 'out');
        join = join && !!w0 && !!w1 && Math.abs(w0.at - w1.at) < 1e-9 && Math.abs(w0.dur - w1.dur) < 1e-9;
        for (let q = 0; q <= 8; q++) { const tt = w1.at + w1.dur * q / 8; const sum = levelAt(a.segs, tt) + levelAt(n.segs, tt); worst = Math.max(worst, Math.abs(sum - 1)); }
      }
      if (t.loop) { const last = ps.find((x) => x.pass === 0 && x.index === t.chunks - 1), first = ps.find((x) => x.pass === 1 && x.index === 0);
        if (last && first) { const o = last.segs.find((g) => g.dir === 'out'), i = first.segs.find((g) => g.dir === 'in'); for (let q = 0; q <= 8; q++) { const tt = i.at + i.dur * q / 8; const g1 = levelAt(last.segs, tt), g2 = levelAt(first.segs, tt); eq = eq && Math.abs(g1 * g1 + g2 * g2 - 1) < 1e-9 && Math.abs(o.at - i.at) < 1e-9; } } }
    }
  }
  ok(join && worst < 1e-9, `chunk joins: the two fades start/end together and sum to 1 (worst deviation ${worst.toExponential(1)})`);
  ok(eq, 'loop join is equal-power (gain^2 + gain^2 = 1)');
  ok(line, 'timeline is continuous: song position - session time stays constant across chunks for every seek');

  const bannedBridge = /PocketNative|criGame|CRIWARE|criware/, banned = /new Audio\(|createMediaElementSource|new Worker\(|createObjectURL|new SharedWorker|AudioWorklet/;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
  const srcs = [...walk(path.join(game, 'src')), path.join(game, 'boot.js'), path.join(game, 'mwp-storage.js')];
  const hit = srcs.filter((f) => { const s = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''); return bannedBridge.test(s) || banned.test(s); }).map((f) => path.relative(game, f));
  ok(hit.length === 0, 'game code has no CRIWARE bridge and no <audio> / worker / blob URL use ' + JSON.stringify(hit));
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
