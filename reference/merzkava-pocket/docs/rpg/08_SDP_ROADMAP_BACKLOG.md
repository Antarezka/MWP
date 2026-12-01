# 08 — Software Development Plan, Roadmap & Unified Backlog

**Status:** DRAFT · Prinsip: **pekerjaan lama yang sudah disetujui dan terpotong limit didahulukan** (D-004). Tidak ada tanggal; estimasi dalam **sesi kerja** (1 sesi ≈ satu jendela kuota) sebagai **rentang** dengan asumsi: kuota Free plan ketat, tanpa sub-agent (D-006), tanpa perangkat uji milik saya, owner meninjau secara asinkron.
Label status (Framework §5): BACKLOG · READY · IN PROGRESS · TESTING · BLOCKED · AWAITING APPROVAL · DONE — NOT FULLY VERIFIED · DONE — VERIFIED · DEFERRED.
Dokumen terkait: [PRD](05_PRD.md) · [SDD](06_SDD.md) · [ADR](07_ADR.md) · [QA](09_QA_TEST_PLAN.md) · [Ledger](02_DECISION_CHANGE_LEDGER.md).

## 1. Fase & gerbang
| Milestone | Isi | Gerbang keluar (bukti) | Estimasi (sesi) |
|---|---|---|---|
| **M0 Stabilkan baseline** | Commit air; game boot bersih; harness benchmark; menu terverifikasi | Smoke headless PASS + log benchmark dapat diekspor | 0,5–1 |
| **M1 HUD & panel** | HUD sesuai referensi, Satiety, EXP tipis, ikon skill, slot kosong, indikator auto, pointer 2-ketuk, reskin Bag/Skill/Karakter/Equipment/Quest/Opsi/Archive, **Node System/Meridian Web** | Tangkapan 5 viewport + persetujuan visual owner | 3–5 |
| **M2 Dunia hidup** | Puddle/riak/kedalaman, sungai tak walkable, awan, kamera, siklus hari/malam, cahaya/bayangan, damage popup/getar | Uji headless per PRD + owner melihat video/tangkapan | 3–4 |
| **M3 Area, mob, aset** | NPC 96, bangunan proper, area luas, zona bracket, 3–4 mob/bracket, transisi, level-gap | Tabel data lulus `A`; owner menyetujui aset | 4–6 |
| **M4 Cerita** | V3 O1–O5, MQ 01–12, cabang, dialog imersif | Checklist alur | 4–8 |
| **M5 Sistem V15** | Equipment, kelas/Ultimate/Advanced, Lv 80+, migrasi save | Uji unit + smoke | 5–9 |
| **M6 Audio & ritme** | Pipeline analisis lagu, runtime ritme, CRI native | Chart reprodusibel; CRI **BLOCKED** lokal | 4–7 |
| **M7 Performa & opsi** | Preset, opsi grafis, keputusan renderer (ADR-001) | **Log benchmark dari Tecno (owner)** | 1–2 |
| **M8 QA & integrasi** | Regresi, sinkron dokumen, merge/push (ADR-005) | Laporan uji jujur; **APK hanya dengan izin owner** | berjalan |
Urutan: M0 → M1 → M2 → M3 → (M4 ∥ M5) → M6 → M7 → M8. Ketergantungan keras: M1 sebelum M2/M3 (HUD dipakai semuanya); Q-14 sebelum reskin; Q-04 sebelum siklus hari; Q-12 sebelum level-gap; Q-06 sebelum runtime ritme; M7 butuh perangkat owner.

## 2. Tugas lama terpotong (dipulihkan dari daftar tugas sesi) — status
| Tugas lama | Status sekarang | Masuk backlog |
|---|---|---|
| #6 bagian modular karakter · #7 animasi 8-arah · #11/#12 model 8-arah | Model 15 + base 8 arah ada di repo; kelengkapan `NEEDS STATUS VERIFICATION` | BL-045 |
| #8 aset dunia · #21 lingkungan beranimasi | Air berlapis selesai (tak ter-commit); cuaca (`weather.js`) **tidak ada**; pohon/daun/bayangan belum | BL-001, BL-030, BL-031, BL-033 |
| #13/#14/#18/#23 verifikasi browser, layout portrait/mini-window, bug UI | Sebagian; belum ada uji sistematis | BL-017, QA |
| #15 9 karakter baru · #22 `ronin_mask` | `NEEDS STATUS VERIFICATION` | BL-045 |
| #16 auto-grind + daftar mob · #19 idle · #20 bar HP | Auto/grind ada (`combat.js`, `auto.js`), tak diuji perangkat | BL-015, BL-042 |
| #27 integrasi v6→v9, #31 V15 | V15 istilah selesai (IU) | — |
| #28 basis #429 | `rpg/base-cleanup` kini bernama `rpg/wip-v15` (dipush 30/11, D-126); tidak ada merge ke `claude-today2` | BL-092 |
| #29 audio CRI · #30 katalog item mandiri · #32 storyline V3 · #33 sisa lama | Belum | BL-070…, BL-050, BL-060 |
| #36 HUD kuning/hitam + ikon kanji | **WIP rusak** | BL-002, BL-010, BL-011 |
Tugas #1–#5, #25–#26, #34, #35, #37 selesai (lihat daftar tugas).

## 3. Backlog terpadu (urut prioritas; lama → baru)
| ID | Tugas | Pri | Dep | Sumber | PRD | Status | Estimasi |
|---|---|---|---|---|---|---|---|
| BL-001 | Commit pekerjaan air berlapis (`water.js` + hook) dengan catatan "headless saja" | P0 | — | D-042 | WTR-001 | READY | 0,1 |
| BL-002 | **Perbaiki HUD WIP agar game boot** (`hud.js` `api.frame`, `hud.css`) | P0 | — | D-035 | HUD-001 | READY | 0,3 |
| BL-003 | Harness benchmark in-app + ekspor log | P0 | — | D-010 | PLT-002 | READY | 0,3 |
| BL-004 | Hapus wallpaper lama dari riwayat remote `rpg/wip-v15` | P0 | **Q-02** | D-031 | MEN-003 | AWAITING APPROVAL | 0,1 |
| BL-010 | HUD ulang sesuai referensi owner (HP, Qi, nama, peta, slot) | P0 | BL-002, Q-14 | D-035/075 | HUD-001/002 | READY | 1–1,5 |
| BL-011 | Ikon skill unik (kanji) + notice OFL font | P0 | BL-010 | D-036/037 | HUD-005, AST-004 | READY | 0,5 |
| BL-012 | **Satiety bar** fungsional di bawah Qi — slot tata letak dicadangkan di BL-010; **pengisian fungsional setelah tugas lama** (urutan owner D-047/078: setelah mis. aset bangunan diganti) | P1 | BL-010, BL-030, BL-041, Q-13 | D-047/078 | HUD-003 | BACKLOG (diurutkan setelah tugas lama) | 0,4 |
| BL-013 | Bar EXP tipis di bawah layar | P0 | BL-010 | D-046 | HUD-004 | READY | 0,2 |
| BL-014 | Frame slot kosong + cahaya berputar mode auto | P1 | BL-010 | D-055/056 | HUD-005/006 | READY | 0,3 |
| BL-015 | Bar HP mob hanya saat bertarung | P1 | — | D-054 | HUD-007 | READY | 0,2 |
| BL-016 | Komponen **Selectable** (pointer 2-ketuk) di semua menu | P0 | — | D-061 | UI-001 | IN PROGRESS (main menu + dialog selesai) | 0,5 |
| BL-017 | Reskin panel: Bag, Skill, Karakter, Equipment, Quest, Opsi, Archive | P0 | BL-016, Q-14 | D-076 | UI-* | READY | 1–2 |
| BL-018 | **Node System / Meridian Web**: reskin + regenerasi enam-kelopak (topologi berbeda) | P0 | BL-017 | D-076, V15 §6 | SYS-004 | READY | 1–1,5 |
| BL-019 | Tab quest fleksibel, log teks kiri-bawah, popup loot | P1 | BL-010 | D-062/063 | UI-002…004 | READY | 0,6 |
| BL-020 | Outline NPC bercahaya + bokeh | P1 | GFX opsi | D-064 | UI-005 | READY | 0,4 |
| BL-030 | Puddle memantul, riak injak, kedalaman+lambat, sungai/kolam tak walkable | P0 | BL-001 | D-043/044/059 | WTR-002…006 | READY | 1 |
| BL-031 | Bayangan awan | P0 | — | D-045 | DAY-003 | READY | 0,3 |
| BL-032 | Kamera dead-zone | P1 | — | D-058 | WLD-002 | READY | 0,2 |
| BL-033 | Siklus hari/malam, cahaya & bayangan obor, refleksi langit danau, BGM malam | P1 | Q-04, Q-05 | D-065…067 | DAY-* | BACKLOG | 1–1,5 |
| BL-034 | Damage popup 3 identitas + getar kamera | P1 | BL-010 | D-057 | CMB-001…003 | READY | 0,5 |
| BL-040 | Potong 4 sheet NPC → 96 PNG | P1 | — | D-049 | AST-003 | READY | 0,6 |
| BL-041 | Bangunan proper dari desain Kultivasi + referensi internet | P1 | Q-07 | D-048/070 | AST-001/002 | AWAITING APPROVAL | 1–2 |
| BL-042 | Area luas + zona per bracket + 3–4 mob/bracket + tier drop | P1 | BL-041 | D-050/051 | MOB-001…003 | BACKLOG | 1–2 |
| BL-043 | Transisi area via gerbang/portal | P1 | BL-042 | D-053 | WLD-001 | BACKLOG | 0,4 |
| BL-044 | Level-gap: fear + damage terasa; taunt | P1 | Q-12 | D-052 | MOB-006/007 | AWAITING APPROVAL | 0,3 |
| BL-045 | Verifikasi model karakter, `ronin_mask`, 7 karakter, prop sheet | P1 | — | tugas lama | — | NEEDS STATUS VERIFICATION | 0,4 |
| BL-050 | Cerita V3 (O1–O5, MQ 01–12, cabang, dialog) | P2 | BL-040, BL-043 | V3 | STO-001 | BACKLOG | 4–8 |
| BL-060 | Modul Equipment (7 slot, Specialist 216 SP bersyarat, Potential) | P2 | BL-017 | V15 §26 | SYS-006 | BACKLOG | 1,5–2,5 |
| BL-061 | Kelas, Skill Tree, Ultimate, Advanced Class tersembunyi | P2 | BL-017 | V15 §8–15 | SYS-005 | BACKLOG | 1–2 |
| BL-062 | Ekosistem Lv 80+ | P2 | BL-042 | V15 §27 | SYS-007/MOB-008 | BACKLOG | 2–3 |
| BL-063 | Versi save + migrasi | P1 | — | SDD §5 | — | BACKLOG | 0,3 |
| BL-070 | CRI native (12 ch, `criGame*`, ADX) | P2 | CI/SDK | D-023 | AUD-001 | **BLOCKED** lokal | 1–2 (+CI) |
| BL-071 | Pipeline analisis lagu + runtime ritme + jalur hold | P2 | Q-06 | D-068 | RHY-001…005 | AWAITING APPROVAL | 2–3 |
| BL-072 | Ganti kunci "realm" pada `beats.json` → Guanghuan Realm | P1 | — | D-020 | RHY-005 | READY | 0,1 |
| BL-080 | Preset & opsi grafis + radius visibilitas | P1 | BL-003 | D-010 | PLT-004/005 | BACKLOG | 0,6 |
| BL-081 | Keputusan renderer setelah benchmark Tecno | P1 | BL-003 + owner | ADR-001 | PLT-003 | BLOCKED (butuh perangkat) | 0,2–1,5 |
| BL-090 | Regresi + laporan uji jujur | P0 | per milestone | Framework | — | berjalan | — |
| BL-097 | **Selaraskan game dengan V19**: gerbang EXP (PRD-SYS-008), kegagalan absorpsi (PRD-SYS-009), string istilah (Origin Persona / Origin Heart, satu per satu) | P0 | D-091/092 | V19 | SYS-008/009 | READY | 0,6 |
| BL-092 | ~~Merge `rpg/base-cleanup` → `claude-today2` (ADR-005)~~ DIGANTIKAN 30/11 (D-126): kerja di `rpg/wip-v15`, tidak ada merge ke `claude-today2` | P2 | istilah bersih, BL-004 | handoff | — | BACKLOG | 0,3 |
| BL-093 | Build APK | — | **izin eksplisit owner** | handoff | — | DEFERRED | — |

## 4. Rekomendasi tugas pertama & kriteria penerimaan
**Mulai dari M0 → BL-002 lalu BL-010 (HUD).** Alasan: (1) instruksi eksplisit terlama yang belum terpenuhi (17:31 → dilaporkan "belum" 3×: 22:41, 04:25, 19:28); (2) `hud.js` **sedang rusak** → risiko build; (3) hampir semua butir 22/11 menempel pada HUD (Satiety, EXP, slot, log, loot, indikator auto).
**Kriteria penerimaan milestone pertama (M0+HUD inti):** game boot tanpa error konsol di 5 viewport; HUD tanpa tumpang tindih; Satiety di bawah Qi & EXP tipis di bawah (PRD-HUD-003/004 lulus uji `A`); tangkapan layar disetujui owner; **tidak** diklaim lulus di perangkat.

## 5. Proses, tinjauan, handoff
Siklus Framework (Phase 0–6). Gerbang persetujuan: paket dokumen ini; Q-03/Q-09/Q-10 memblokir; Q lain per milestone. Setiap akhir sesi: Session Handoff ([10](10_RISK_CHANGELOG_HANDOFF.md)); Ledger diperbarui untuk tiap keputusan owner baru; PRD/SDD/Canon Index disinkronkan bila perilaku berubah.
