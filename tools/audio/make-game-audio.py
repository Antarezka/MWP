#!/usr/bin/env python3
"""Game BGM + cues -> streamable Ogg Vorbis chunks for the in-game Web Audio engine (no CRIWARE, no <audio>).

  python3 tools/audio/make-game-audio.py --src <dir with the 7 source MP3s> --cues <dir with the 2 cue WAVs> [--quality 4]

Each track is decoded to 48 kHz stereo, cut into CHUNK s pieces and every piece is stored with OVERLAP s of extra audio on each side
(audio/<id>/NNN.ogg). The engine decodes only the chunk(s) it needs, so a 3 minute song costs ~16 MB of RAM instead of ~70 MB and starts after
one small decode. Neighbouring chunks carry identical audio in the overlap, so a linear crossfade there reproduces the song exactly (verified below).
Needs ffmpeg (libvorbis) + numpy; deterministic. Output: android/app/src/main/assets/game/audio/ (manifest.json, <id>/NNN.ogg, cues/*.ogg).
"""
import argparse, json, os, subprocess, sys, shutil
import numpy as np

RATE, CHUNK, OVERLAP = 48000, 20, 0.3
TRACKS = {  # id -> (source file, loop, note)
    "menu":  ("game-main-menu.mp3", True,  "Game main menu BGM (not for the app main menu)"),
    "day":   ("day-cycle.mp3",      True,  "In-game day-cycle BGM"),
    "beat1": ("bgm-beatmap-1.mp3",  False, "Aura Repulsion beatmap 1"),
    "beat2": ("bgm-beatmap-2.mp3",  False, "Aura Repulsion beatmap 2"),
    "beat3": ("bgm-beatmap-3.mp3",  False, "Aura Repulsion beatmap 3"),
    "beat4": ("bgm-beatmap-4.mp3",  False, "Aura Repulsion beatmap 4"),
    "beat5": ("bgm-beatmap-5.mp3",  False, "Aura Repulsion beatmap 5"),
}
CUES = {"pressure": "sound_pressure.wav", "guanghuan": "guanghuang_show_start_up.wav"}
ALIASES = {f"beatmap{i}": f"beat{i}" for i in range(1, 6)}
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "android", "app", "src", "main", "assets", "game", "audio")

def run(cmd, data=None):
    r = subprocess.run(cmd, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if r.returncode: sys.exit(r.stderr.decode(errors="replace")[-1500:])
    return r.stdout

def decode(path):
    raw = run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-"])
    return np.frombuffer(raw, dtype="<f4").reshape(-1, 2)

def encode(pcm, out, q):
    run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-", "-c:a", "libvorbis", "-q:a", str(q), out], pcm.astype("<f4").tobytes())

def plan(n):
    """[(start, end)] sample ranges of the stored chunks for a track of n samples."""
    L, O = CHUNK * RATE, round(OVERLAP * RATE); k = -(-n // L)
    return [(max(0, i * L - O), min(n, (i + 1) * L + O)) for i in range(k)]

def verify(pcm, d, k):
    """Decode the stored chunks again and cross-fade them the way the engine does; return (SNR dB, worst sample error)."""
    n = len(pcm); O = round(OVERLAP * RATE); out = np.zeros_like(pcm); L = CHUNK * RATE
    for i, (s, e) in enumerate(plan(n)):
        c = decode(os.path.join(d, f"{i:03d}.ogg"))
        if len(c) != e - s: sys.exit(f"chunk {i}: decoded {len(c)} samples, expected {e - s}")
        g = np.ones(len(c), dtype=np.float32)
        if i > 0: g[: 2 * O] = np.linspace(0, 1, 2 * O, dtype=np.float32)               # fade in across the shared 2*O window
        if i < k - 1: g[-2 * O:] *= np.linspace(1, 0, 2 * O, dtype=np.float32)          # fade out across the next shared window
        out[s:e] += c * g[:, None]
    err = out - pcm
    return 10 * np.log10((pcm ** 2).sum() / max((err ** 2).sum(), 1e-20)), float(np.abs(err).max())

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--src", required=True); ap.add_argument("--cues", required=True); ap.add_argument("--quality", type=float, default=4)
    a = ap.parse_args(); shutil.rmtree(OUT, ignore_errors=True); os.makedirs(os.path.join(OUT, "cues"))
    man = {"v": 1, "rate": RATE, "chunk": CHUNK, "overlap": OVERLAP, "quality": a.quality, "tracks": {}, "alias": ALIASES, "cues": {}}
    total = 0
    for tid, (fn, loop, note) in TRACKS.items():
        pcm = decode(os.path.join(a.src, fn)); d = os.path.join(OUT, tid); os.makedirs(d); P = plan(len(pcm))
        for i, (s, e) in enumerate(P): encode(pcm[s:e], os.path.join(d, f"{i:03d}.ogg"), a.quality)
        snr, worst = verify(pcm, d, len(P)); size = sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d)); total += size
        man["tracks"][tid] = {"samples": len(pcm), "dur": round(len(pcm) / RATE, 3), "chunks": len(P), "loop": loop, "note": note}
        print(f"{tid:6s} {len(pcm) / RATE:8.3f} s  {len(P):2d} chunks  {size // 1024:5d} KB  rebuild SNR {snr:5.1f} dB  max err {worst:.4f}")
    for cid, fn in CUES.items():
        pcm = decode(os.path.join(a.cues, fn)); out = os.path.join(OUT, "cues", cid + ".ogg"); encode(pcm, out, a.quality); total += os.path.getsize(out)
        man["cues"][cid] = {"file": f"cues/{cid}.ogg", "samples": len(pcm), "dur": round(len(pcm) / RATE, 3)}; print(f"cue {cid}: {len(pcm) / RATE:.2f} s")
    json.dump(man, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)
    print(f"total {total / 1048576:.1f} MB")

if __name__ == "__main__":
    main()
