# 01 — Source Audit & Project Baseline Report (Merzkava Pocket · Game)

**Tanggal:** Min 22 Nov 2026 · **Status dokumen:** `PARTIAL — CHAT HISTORY NOT YET AUDITED`
**Dibuat oleh:** Claude (sesi `5cee2730…`, repo `Antarezka/Merzkava-Pocket`, cabang kerja `rpg/base-cleanup`, HEAD `b77eade`)
**Menjawab:** Brief §3, §9 Step 1, 2, 5 · Framework §10.
**Dokumen terkait:** [02 Ledger](02_DECISION_CHANGE_LEDGER.md) · [03 Canon Index](03_CANON_INDEX.md) · [08 SDP/Roadmap](08_SDP_ROADMAP_BACKLOG.md)

> **Pernyataan kelengkapan (jujur):** rekonstruksi ini **belum lengkap**. Riwayat percakapan Claude sebelum Sab 21 Nov 22:44 **tidak dapat dibaca langsung** dari sesi ini; hanya ringkasan yang saya tulis sendiri saat konteks dipadatkan yang tersisa. Memori Project tidak dapat dibaca (sesi ini tidak punya rute memori). Tidak ada klaim bahwa percakapan lain sudah ditinjau.

---

## 1. Inventaris sumber (Step 1)

| # | Sumber | Aksesibel? | Dibaca penuh? | Keandalan sebagai bukti |
|---|---|---|---|---|
| S1 | Pesan owner di transkrip sesi ini sejak Sab 21 Nov 22:44 (6 pesan: 21/11 22:44; 22/11 04:25, 04:40, 09:22, 09:23, 14:23) | Ya | Ya (verbatim) | **Tinggi** (kata asli) |
| S2 | Pesan owner **sebelum** 21/11 22:44 (≈ 20 pesan, 20–21 Nov) | **Hanya via ringkasan buatan saya** | Tidak — kata asli hilang | **Sedang** (turunan; ditandai `S` di Ledger) |
| S3 | Percakapan Claude lain / riwayat Project | **Tidak** | — | Tidak ada. Tidak dikarang. |
| S4 | Memori Project | **Tidak** (tidak ada rute memori di sesi ini) | — | Tidak ada |
| S5 | `Merzkava_Project_Development_Framework.md`, `Merzkava_Master_Documentation_Reconstruction_Brief.md` (Project Knowledge) | Ya | Ya | Proses (bukan canon) |
| S6 | `V15_Merzkava_Origin_Guanghuan.html` | Ya | **Ya**, §1–§27 + changelog (tabel efek 798 node tidak dibaca baris-per-baris; hanya struktur/hitungannya) | Baseline sistem |
| S7 | `V3_Merzkava_Storyline_Tree.html` | Ya | **Ya** | Baseline cerita |
| S8 | Folder lampiran owner (116 berkas, 14–22 Nov) | Ya | **Sebagian** — diindeks (§2), isi gambar **tidak** ditinjau ulang satu-per-satu di fase ini | Bukti kronologi & referensi visual |
| S9 | 7 transkrip sub-agent (17 & 20 Nov) | Ya | Brief dibaca; semuanya berhenti oleh *5-hour limit*; tidak ada keluaran terverifikasi | Bukti tugas terpotong |
| S10 | Repo `Antarezka/Merzkava-Pocket` (cabang `rpg/base-cleanup`, `rpg/wip-v15`, `claude-today2`), `CLAUDE_GAME_REPLACEMENT_HANDOFF.md` | Ya | Ya (git log, struktur, handoff) | Bukti implementasi |
| S11 | Repo lama `/home/claude/merzkava-pocket` (`feat/game-mode-rebuild`) | Ya | Tidak ditinjau ulang | Arsip |
| S13 | `V17_Merzkava_Origin_Guanghuan.html` + `V6_Merzkava_Origin_Name_Database.md` (zip `f9036e59-Merzkava_V17_V6_Files.zip`, diterima 24/11) | Ya | **Ya**: V17 changelog, §18–19 (istilah), pencocokan frasa kunci V15↔V17; V6 §2, §7, catatan revisi & validasi. Tabel efek node & seluruh 108 entri katalog **tidak** dibaca satu-per-satu | **Baseline sistem terbaru** (menggantikan S6 untuk istilah; V15/V16 = historis); V6 = katalog nama Origin Persona |
| S14 | `V19_Merzkava_Origin_Guanghuan.html` (zip V19, diterima 24/11 17:03; di-sync ke Project 25/11 03:46) | Ya | **Ya**: diff teks penuh V17↔V19 (112 baris selisih): judul/versi, tabel realm & §19 gerbang berulang (MAX EXP), §20 diagram breakthrough, kegagalan absorpsi (candidate Guanghuan), changelog v19 + v18 (historis). Bagian lain tidak berubah | **Baseline sistem terbaru** — menggantikan S13 untuk teks sistem (S13/V17 = historis; V6 tetap katalog nama) |
| S12 | Repositori lore "Merzkava Universe" (disebut V15 §27.2) | **Tidak** | — | Tidak diverifikasi; tidak ada fakta lore yang dikarang |

**Sumber yang diharapkan tetapi hilang/tidak terjangkau:** S2 kata asli, S3, S4, S12, dan **isi 6 video MP4 lama** (tidak ditonton ulang di fase ini; hanya video air 22/11 yang pernah ditinjau).

## 2. Indeks lampiran owner (116 berkas)

Kronologi di bawah memakai *waktu berkas di disk* (≈ waktu sinkron, **bukan** waktu pesan; akurat ±jam).

| Waktu (≈) | Jumlah | Isi (yang terverifikasi) | Isi (tidak diverifikasi ulang) |
|---|---|---|---|
| 14/11 10:26–20:38 | ±40 | **20:38:** 2 sheet bangunan "Kultivasi" (`19873529` Player Housing L1–L3, `626f32aa` Districts & Economy) | Sisanya: referensi UI/HUD & gambar awal (sebagian duplikat byte-identik dengan nama berbeda) · 2 MP4 |
| 15/11 04:41–13:02 | 9 | — | Kemungkinan sheet karakter 8-arah |
| 16/11 12:57 | 18 | — | Kemungkinan sheet 9 karakter/model |
| 17/11 02:02 | 3 MP4 | — | Tidak ditinjau |
| **17/11 13:10** | 12 | **4 sheet NPC (96 NPC)**: `eac866d2` Military, `741009a9` Academy/Sect, `8da34645` East More, `fac5efde` East Single · **7 sheet monster (35 monster)**: `8edd902d`, `7b1536ff`, `9520b901`, `7858f274`, `5be8d6b6`, `d221af7f`, `8ba54898` · **1 sheet prop/lingkungan** `4d217960` | — |
| 17/11 19:21–19:24 | 7 + MP4 | — | Tidak ditinjau |
| 19/11 08:46 – 20/11 08:37 | ±12 | Rantai spesifikasi: `c47c0e1c` (arsitektur, 11 KB, 19/11) → `33480c6c` (v2 advanced classes, 19/11 19:06) → `2fe7470a` (v4, 20/11 03:07) → `f6420be4` (v6, 20/11 08:37) | v2/v4 **belum** di-diff terhadap V15 di fase ini |
| 20/11 13:55–13:59 | 6 | `a520b347` spec v9 · `0d381f2a` **zip BGM** (26 MB) · 4 gambar referensi UI (13:59) | — |
| 20/11 18:53 | 1 | `e010d589` **V13** | v9→V13 sudah di-diff (sesi sebelumnya) |
| 21/11 07:27 | 2 | `ee426f58` **V15** · `65cf038d` *The_Unfortunate_Sleeping_God.mp3* | — |
| 21/11 12:23 | 1 | `785012c6` **V3** | — |
| 21/11 17:22 | 1 | gambar referensi dialog/pointer | — |
| 21/11 22:44 | 1 | `f7ca4fbf` wallpaper menu (webp 125 410 B) — **DITARIK** (lihat D-031) | — |
| 22/11 04:25 | 2 | gambar + `1000243816.mp4` contoh air | — |
| 22/11 14:23 | 1 | `d625b69a` **GIF wallpaper menu baru** (643×1329, 40 frame, 2,96 s, loop) — dipakai | — |

Rantai versi spesifikasi yang tersedia: **c47c… → v2 → v4 → v6 → v9 → V13 → V15** (+ V3 cerita). Hanya v6→v9, v9→V13, dan V15 penuh yang sudah dibandingkan; **v4→v6 dan v2/v4 belum** → status `NEEDS STATUS VERIFICATION`.

## 3. Hierarki otoritas yang diterapkan (Brief §2.1)

1. Instruksi/koreksi eksplisit terbaru owner → 2. instruksi owner lama yang masih berlaku → 3. spesifikasi terkonfirmasi → 4. **V15** (sistem) → 5. **V3** (cerita) → 6. berkas build saat ini (bukti implementasi, bukan niat) → 7. saran Claude (tidak pernah dianggap canon).
Framework §2 menyatakan urutan ini baru *default* "setelah owner mengonfirmasi" → **Q-10** meminta konfirmasi.

## 4. Isi & cakupan baseline

**V15** (judul file "v15", tetapi isi baris-7 berbunyi *"Version 13"*, footer *v15*, ada penanda "UPDATED IN v10", changelog v15/v14) — arsitektur: Base Stats & pool, Stat Points, **Meridian Web** (6 path × 133 node × 6 SP), 8 kelas + skill tree + 4 Ultimate/kelas, **Advanced Class tersembunyi** (Heavenly Demon / Heavenly Sovereign), **Origin Awakening** (gacha 1–100 + mutasi 10%), **Guanghuan** 9 realm (Lv 2–666, slot 1–9), **Origin Devourer**, 9 **Origin Parts**/grade usia, **Absorption** (1 hari in-game, Satiety, kegagalan), **Aura Repulsion** (mini-game ritme), layanan Awakening, sistem UI, **§23** efek lingkungan/air 3 lapis, **§24** combat feedback, **§25** performa, **§26** equipment (7 slot, Specialist EQP 216 SP bersyarat), **§27** ekosistem PvE Lv 80+.
**V3** (judul "V3", footer *"V2"*): Opening O1–O5, MQ 01–12, percabangan A/B (pekerjaan ekstra), Event Kekaisaran E1–E2, pengenalan Combat Class C1–C3 (jalur Assassin / Trade Guild), jalur SQ, catatan pengembangan (aset NPC/bangunan, dialog imersif didelegasikan ke Claude), aturan transisi map.

## 5. Implementasi saat ini (Step 5) — dipisah dari niat desain

### 5.1 Cabang & komit
| Ref | Isi | Posisi |
|---|---|---|
| `4aa649d` | Rilis **#429** (basis, v.0.01.007) | upstream |
| `8b5d0f4` | "Rebuild Game as a self-contained RPG on the release #429 base" | lokal + remote `rpg/wip-v15` |
| `777611e` | Terminologi V15 + wallpaper lama (ditarik) | lokal + **remote `rpg/wip-v15`** ⚠ |
| `b77eade` | Wallpaper GIF baru, tombol dipindah kiri | **lokal saja** |
| Tidak di-commit | `art/water.js` (+ hook di `animate.js`, `world.js`, `zones.js`) — air berlapis | dikerjakan, uji headless |
| Tidak di-commit | `hud.js`, `icons.js`, `skillui.js`, `art/glyphs.js` — **WIP HUD, tidak konsisten (rusak di tengah edit)** | jangan di-commit apa adanya |
Remote `claude-today2` = `80cbef8` (bukan basis build; belum disentuh).

### 5.2 Kode game (`review-apk/web/src/game`, 46 berkas, 5 238 baris)
`engine.js` (Canvas 2D, loop, kamera, interaksi), `combat.js` (grind, level-gap), `auto.js` (slot cepat/Auto Draw/Automation), `dialogue.js`, `aura.js` (ritme), `ui.js`/`charui.js`/`skillui.js` (panel), `hud.js`, `data/*` (areas, biomes, catalog, clock, economy, items, meridian, mobs, npcs, progression, quests, realms, skills, state), `art/*` (world, zones, water, animate, mobs, charkit, models, face, guanghuan, ink, paint…).

### 5.3 Aset
| Jenis | Ada di repo | Catatan |
|---|---|---|
| Monster | 35 PNG (`game-art/monsters`) | Cocok dengan 35 monster di 7 sheet |
| Model karakter | 15 model (`game-art/models`) + `base` 8 arah + `parts` | — |
| Bangunan | **3 PNG** (`house_l1–l3`) | Inilah "tempelan" yang owner nilai jelek; sheet Kultivasi (district, bank, pill pavilion, dst.) **belum dipotong** |
| **NPC** | **Tidak ada** (`game-art/npcs` tidak ada) | 4 sheet / 96 NPC **belum dipotong** (agent mati karena limit) |
| Prop lingkungan | `game-art/world/{atlas1,sprites}` (isi tidak diaudit) | Sheet `4d217960` — status potong `NEEDS STATUS VERIFICATION` |
| Menu | `bg.webp` (WebP animasi), `logo.webp`, 5 tombol | Baru (komit `b77eade`) |
| Audio | `public/game-data/beats.json` (5 lagu, BPM 92–97,5, 9 chart/lagu, kunci "realm 1–9" = label lama) | Native CRI **belum ada** |

### 5.4 Fitur: niat vs implementasi vs pengujian
Lihat tabel status di [Ledger §D](02_DECISION_CHANGE_LEDGER.md). Ringkas: *kode ada tapi belum teruji di perangkat* untuk hampir semua; **tidak ada** satu pun yang berstatus `DONE — VERIFIED` pada perangkat Android.

### 5.5 Pengujian yang benar-benar dilakukan (bukti)
| Uji | Hasil | Lingkungan |
|---|---|---|
| Smoke V15 (awaken→origin→absorb) | PASS (sesi sebelumnya, headless) | Chromium headless |
| Render menu 390×844 & 412×915, tanpa error konsol | PASS | Chromium headless (Playwright) |
| WebP animasi benar-benar bergerak (frame berbeda ≤0,67 % piksel/0,8 s — gerak halus memang sifat GIF aslinya) | PASS | Chromium headless |
| Air berlapis: visual + biaya ≈ +13 ms/frame | PASS visual; performa **bukan** representatif | Chromium headless, render software |
| Perangkat Android, Tecno Spark Go 1, offline APK, CI | **NOT TESTED** | — |

## 6. Tugas terpotong limit (Step 7 Brief §7)
1. Tujuh sub-agent (aset bangunan, monster, prop, NPC; Meridian V13; Equipment; cuaca/air) → semua berhenti di *5-hour limit* setelah ≤17 panggilan alat; **tidak ada keluaran terverifikasi**. Cek repo: `weather.js` & modul Equipment **tidak ada**; folder `npcs` tidak ada; monster 35 PNG ada.
2. HUD kuning/hitam bersudut + ikon skill kanji — **terhenti di tengah edit** (`hud.js` rusak).
3. Perintah owner 04:40 (pantulan puddle, riak injak, sungai/kolam tak bisa diinjak, bayangan awan, bar EXP tipis di bawah) — **belum**.
4. Daftar tugas lama (#6–#33) di sesi ini sebagian basi (repo lama); status tiap butir → `NEEDS STATUS VERIFICATION` di backlog.

## 7. Temuan & celah utama
Konflik/ambiguitas → [Ledger §E (C-01…)](02_DECISION_CHANGE_LEDGER.md). Celah terbesar: **riwayat chat tak terjangkau** (owner menyebut perubahannya "luas"; daftar saya hampir pasti kurang). Mohon ekspor/tempel percakapan kunci (→ Q-09).

## 8. Pernyataan kepercayaan
- Kelengkapan sumber: **tidak dapat dihitung secara andal** — V15, V3, framework, 6 pesan verbatim, indeks lampiran, repo: lengkap; riwayat chat awal: tidak ada.
- Kepercayaan atas baseline V15/V3: **tinggi**. Atas daftar perubahan pasca-V15: **sedang–rendah** (S2 turunan).
- Dokumen ini **tidak boleh** ditandai selesai sampai Q-09 terjawab.
