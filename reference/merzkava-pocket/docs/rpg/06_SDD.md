# 06 — Software Design Description (SDD)

**Status:** DRAFT. Pilihan teknis di sini = **rekomendasi Claude (`RQ`)**, bukan keputusan owner, kecuali ditandai *implementasi ada*. Keputusan penting → [07 ADR](07_ADR.md). Persyaratan → [05 PRD](05_PRD.md).

## 1. Konteks & batasan (fakta)
- Game hidup **di dalam WebView app Merzkava Pocket** (Android). Modul: `mountGame(host,{identity,storage,base,onExit}) → {destroy, back, setSuspended, _debug}`; CSS `game.css` dimuat runtime; simpan di kunci `mp-game-v1:`.
- **Offline penuh**; aset di `public/game-art`, `public/game-data`. Tidak ada Phaser/PXL (D-009).
- Audio game wajib lewat **CRI** (guard CI melarang `new Audio(`, `AudioContext`, `webkitAudioContext`, `canPlayType`, `<audio`, createElement audio). Tidak ada SDK/NDK di lingkungan kerja → **jalur native tak bisa dibangun/diuji lokal**.
- Perangkat acuan (GSMArena): **Tecno Spark Go 1** — Unisoc T615 (12 nm; 2×A75 1,8 GHz + 6×A55 1,6 GHz), **Mali-G57 MP1**, RAM 3/4 GB, layar 6,67″ IPS **720×1600, 120 Hz** (ulasan pengguna: turun ke 60 Hz di app berat), Android 14 **Go edition**. Implikasi: GPU **satu inti**, fill-rate terbatas, memori per-app ketat (Android Go).
- Lingkungan uji saya: Chromium headless render software → **tidak mewakili** performa perangkat.

## 2. Arsitektur modul
Saat ini (`src/game`, 46 berkas): `engine.js` (loop, kamera, entitas), `combat.js`, `auto.js`, `dialogue.js`, `aura.js`, `hud.js`, `ui.js`/`charui.js`/`skillui.js`, `data/*`, `art/*`.
Target (evolusi, tanpa rewrite besar): **core** (clock, rng berbenih, save/migrasi) · **sim** (combat, mob AI, quest, progresi) · **render** (antarmuka `Renderer`: `beginFrame/drawWorld/drawFx/endFrame`, tingkat kualitas) · **ui** (panel DOM + token tema + komponen pointer 2-ketuk) · **audio** (direktur → `PocketNative.cri*`) · **data** (katalog, area, mob, drop).

## 3. Evaluasi renderer (Brief §6E — wajib dokumentasikan alasan)
| Opsi | Kecocokan fitur (siang/malam, bayangan obor, air, bokeh, awan) | Performa di Mali-G57 MP1 | Memori | Biaya rekayasa | Risiko | Catatan |
|---|---|---|---|---|---|---|
| **A. Canvas 2D (kini) + tingkat kualitas** | Cukup dengan trik: overlay cahaya resolusi ¼, siluet pipih sebagai bayangan, bokeh = blur via downscale, awan = tekstur tergulir | CPU-raster + GPU-compose WebView; mahal bila banyak `shadowBlur`/blend layar penuh | Rendah | **Rendah** (sudah ada 5,2k baris) | Frame-time tak terprediksi bila efek bertumpuk | Dipakai sekarang |
| B. WebGL2/1 kustom (sprite batch + shader) | Terbaik: lightmap, refraksi air, bokeh/DoF, color-grading dalam shader | Batch 1 draw-call; tetapi **fill-rate 720×1600 × multi-pass** menekan G57 MP1; kehilangan context GL | Sedang | **Tinggi** (±1,5–2,5k baris, shader, fallback) | Variasi WebView GPU; debugging tanpa perangkat | Opsi bila A gagal |
| C. Pustaka (PixiJS) | Sama dengan B, batching siap pakai | Sama dengan B | Sedang (+bundle) | Sedang | Menambah dependensi (dilarang tanpa persetujuan, Framework §4) | Tidak direkomendasikan sekarang |
| D. Engine native (Unity/Godot/libGDX) | Baik | Baik | Besar | **Sangat tinggi** | Memecah integrasi menu Game di dalam Pocket | Di luar cakupan |
**Rekomendasi (ADR-001, menunggu Q-03):** pertahankan **A** di belakang antarmuka `Renderer`, bangun **benchmark in-app** (PRD-PLT-002) dan **preset kualitas**; **baru** beralih ke B bila owner menjalankan benchmark di Tecno dan p95 > 22 ms pada Medium dengan adegan stres baku. Alasan: tak ada perangkat untuk pengukuran saya; B mahal dan baru bernilai bila A terbukti gagal; fitur V15 §23–25 sengaja "ringan".
**Peta fitur → teknik (A):**
| Fitur | Teknik | Biaya terkontrol |
|---|---|---|
| Siklus hari | Satu overlay warna + gradasi (multiply) dari tabel jam→warna | 1 fill |
| Cahaya obor/api | Lightmap ¼ resolusi (radial gradient), maks 3 sumber aktif/frame | 1 draw kecil + 1 composite |
| Bayangan logis | Siluet sprite dipipihkan, arah menjauhi sumber, alfa ~ jarak | per entitas dekat cahaya |
| Bayangan awan | Tekstur bayangan prabuat, digulir, alfa kecil | 1 draw |
| Air 3 lapis | `water.js` (baked S=2 + komposit) — **ada** | ≈ +13 ms (headless) → perlu tuning |
| Pantulan puddle/danau | Sprite pemain/NPC dibalik + alfa + strip bergelombang; langit malam = gradien + bintang prabuat | per entitas dekat air |
| Bokeh | Snapshot ¼ → blur box → komposit dengan masker NPC | opsi, default Off di Low |
| Hujan/salju/daun | Partikel dipool, dipotong di luar layar | batas jumlah per preset |
| Damage popup | Teks dicache sebagai sprite, dipool | tanpa alokasi per-hit |
| Getar kamera | Offset trauma-based (peluruhan eksponensial) | murah |
| Kamera | Dead-zone + damp | murah |
**Anggaran:** frame target 16,7 ms (60 fps) / batas 22 ms; DPR dibatasi (skala render 0,75–1,0 sebagai opsi); total memori aset ter-decode < 150 MB (usulan); tidak ada atlas > 2048²; `getImageData` dilarang di jalur frame.

## 4. Offline & aset
Semua aset di APK; tidak ada fetch jaringan; uji PRD-PLT-001. Wallpaper menu = WebP animasi (182 KB; decode ±3,4 MB/frame oleh WebView, dikelola browser). Frame menu = WebP 941×1672 + alfa (195 KB). **Provenans aset**: dicatat di Ledger C-06 (lisensi wallpaper & sheet berasal dari owner, tak diverifikasi).

## 5. State, save, persistensi
Kunci `mp-game-v1:`; tambahkan `schemaVersion` + migrasi berurutan; autosave periodik + saat `setSuspended`; jam sim disimpan; mutasi atomik (tulis salinan lalu swap); save rusak → tawarkan reset tanpa menghapus kunci lain. Konversi waktu: **tak ditetapkan** (Q-04; kini 1 hari = 30 menit nyata, asumsi Claude).

## 6. Aura Repulsion — arsitektur ritme (PRD-RHY)
**Pipeline offline (di mesin pengembang, bukan di perangkat):** (1) decode → mono 22,05 kHz; (2) STFT; (3) **tempo/beat**: onset spectral-flux + autokorelasi → BPM & offset; (4) **bass**: band 30–150 Hz → envelope onset → note "kick" (tap); (5) **melodi**: pitch/chroma tracking pada band 200–2000 Hz, segmen kontinu ≥ ~350 ms → **hold/slider**; (6) segmentasi bagian (intro/verse/chorus) dari energi; (7) **kesulitan 1–9**: ambang kekuatan onset + subdivisi minimal (1/1→1/4 beat) + batas jarak; realm 8–9 tambah silang & tahan panjang; (8) keluaran JSON `{v:2, songs:[{id,file,bpm,offset,dur,sections,charts:{1..9:[{t,type:"tap"|"hold",d?,seed}]}}]}`. Skrip analisis awal sudah ada (`analyse.py`, `beats.json` v1 = beat saja) → di-upgrade.
**Waktu proses:** jam acuan = **waktu audio CRI** (`criGameTimeMs`); fallback `performance.now` bila native belum ada; kalibrasi offset (±200 ms) di Opsi; input pakai `pointerdown.timeStamp`.
**Penilaian (usulan, dikunci setelah playtest):** Perfect ±35 ms · Great ±70 · Good ±105 · Bad ±140 · Miss > 140; hold = kepala diketuk + tick mengikuti + lepas di akhir. **Posisi** bubble: acak berbenih (V15 "randomized positions") dengan aturan jarak & kontinuitas jalur; **jalur hold** berupa kurva (titik kontrol) yang diikuti jari.
**Paralel dengan absorpsi:** timer absorpsi & Satiety memakai jam sim terpisah dan **tidak berhenti** saat minigame (V15 §19).
Rujukan desain: osu! (hit circle, approach circle, slider), tanpa menyalin aset/beatmap.

## 7. Audio (CRI)
Rantai: direktur JS (`game-audio.js`: `criGameEnter/Exit/Play/Stop/Volume/Sfx/TimeMs/Pause`) → `window.PocketNative.cri*` → `PocketCriAudioRuntime.java` → `cri_audio_jni.cpp`. Perubahan: **6 → 12 channel** (C-05; mengubah kontrak CI), trek `menu`/`day`/`beat1–5`, SFX; **malam**: volume lebih rendah + low-pass (D-067; "lebih lambat" butuh time-stretch → Q-05). Encoding ADX dan pengujian: **tidak mungkin lokal** (tak ada SDK) → butuh build CI + perangkat; status `BLOCKED` untuk verifikasi.

## 8. Arsitektur UI
DOM untuk HUD/panel, Canvas untuk dunia. **Token tema CSS** (warna, sudut miring `clip-path`, garis, bayangan) + komponen bersama: *Panel*, *TabBar*, *Card*, *Grid slot*, *Bar* (HP/Qi/Satiety/EXP), *Selectable* (pointer 2-ketuk, dipakai semua menu & dialog). Reskin besar-besaran dilakukan lewat token + kelas yang sudah ada (`.gp-card`, `.gs-sec`, `.gm-btn`) agar logika panel tidak ditulis ulang (ADR-003). Tata letak adaptif 340–460 px logis; target sentuh ≥ 40 px; mini-window 340×560.
**Menu utama (ada, ADR-007):** bingkai PNG pemilik di atas wallpaper animasi; plat tombol baked → `<button>` transparan; pointer 2-ketuk; teks `ROLE · nama` sebagai teks hidup pada plat kanan-bawah.

## 9. Dunia, area, transisi
Peta ubin (`world.js` home 28×42 @64 px; `zones.js` 24×40). Rencana: area lebih luas, **zona per bracket level**, gerbang/jalur dengan titik spawn di ubin entrance (tidak di tengah), fade singkat, portal sebagai pengecualian; entitas di luar radius visibilitas tidak di-update/digambar (opsi).

## 10. Mob, AI, combat
FSM sederhana: idle → patrol → aggro → chase → attack → (fear/flee) → leash/return. Modifikator level-gap: `gap = playerLv − mobLv`; fear & pengali damage bila `gap` besar positif (angka usulan); arah taunt menunggu Q-12. Bar HP: timer 3 s setelah interaksi. Damage: pipeline tunggal → popup berpool → getar trauma-based. Auto-grind menyalakan indikator cahaya berputar.

## 11. Pipeline aset
Sheet → potong (OpenCV) → RGBA PNG → WebP/atlas; label & bayangan terpanggang dihapus; **bangunan digambar ulang** dari desain sheet Kultivasi (hanok) agar menyatu (C-01); referensi arsitektur internet dicatat (tautan + lisensi), tidak disalin; catatan lisensi font (Noto Sans CJK OFL untuk `glyphs.js`).

## 12. Performa & opsi grafis
Preset **Low/Medium/High**; opsi terpisah: kualitas air (lapis), refleksi, bayangan/cahaya, bokeh, cuaca/partikel, getar kamera, efek damage, **radius visibilitas NPC/gerak**, skala render. Fallback otomatis: p95 > 30 ms selama 10 s → tawarkan turun preset. **Harness benchmark** mengekspor log (FPS, p50/p95/p99, memori) agar owner menjalankannya di Tecno; hasil headless diberi label "bukan representatif".

## 13. Kegagalan & kompatibilitas
Kehilangan context/kanvas → rebuild & lanjut; error runtime → tampilkan layar aman & kembali ke menu tanpa merusak save; WebView lama tanpa fitur → fallback statis (mis. latar solid bila WebP gagal, PRD-MEN-001); memori rendah → turunkan preset.
