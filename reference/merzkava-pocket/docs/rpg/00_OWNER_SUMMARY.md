# 00 — Ringkasan untuk Owner (Bahasa Indonesia) · Paket Dokumentasi Merzkava v0.1 DRAFT

**Status paket: MENUNGGU PERSETUJUAN OWNER.** Baseline berlabel **PARTIAL — CHAT HISTORY NOT YET AUDITED**: yang saya audit hanya apa yang benar-benar dapat saya akses (lihat [01](01_SOURCE_AUDIT_AND_BASELINE.md)): V19 (+V6; V17/V15 historis), V3, Framework, Brief, repo `Merzkava-Pocket`, 116 lampiran, 6 pesan verbatim 21–22 Nov, dan ringkasan sesi. Riwayat chat lama **tidak** tersedia → tidak saya karang.

## Isi paket
| # | Berkas | Isi |
|---|---|---|
| 01 | Source Audit & Baseline | sumber, kronologi, kondisi kode saat ini, tes yang benar-benar jalan |
| 02 | Decision & Change Ledger | 85 keputusan (D-079…099 baru), 13 aturan dipertahankan, 17 konflik (C-02 selesai), 15 pertanyaan (Q-11, Q-14 terjawab; Q-15 baru) |
| 03 | Canon Index | peta sumber otoritatif |
| 04 | GDD · 05 PRD (ID bisa diuji) · 06 SDD (evaluasi renderer, ritme) · 07 ADR |
| 08 | SDP + Roadmap + Backlog terpadu (tugas terpotong didahulukan) |
| 09 | QA Test Plan + laporan uji jujur |
| 10 | Risk Register, Changelog, Session Handoff |

## Yang perlu jawaban kamu (singkat)
- ⛔ **Q-09** — bisa tempel/ekspor chat lama (bagian kuncinya saja cukup)? Tanpa itu baseline tetap PARTIAL.
- ⛔ **Q-10** — urutan otoritas: keputusan terbaru → spek terkonfirmasi → V15 → legacy. Setuju?
- ⛔ **Q-03** — renderer: Canvas 2D bertingkat + benchmark di Tecno; WebGL hanya bila p95 > 22 ms. Setuju?
- **Q-02** — izinkan saya hapus/force-push cabang remote `rpg/wip-v15` (masih memuat wallpaper lama di riwayatnya)?
- ~~Q-14~~ — **terjawab** lewat 17 mock menu kamu (panel tinta teal + kartu washi krem). Kalau maksudmu lain, bilang.
- **V19 (24/11, masuk Project 25/11)** — **baseline sistem terbaru**; V15/V16/V17 = historis. Dua perubahan mekanik: (1) **Slot 2–9 butuh slot sebelumnya terisi + level cap + bar EXP penuh (MAX EXP)**, Origin Heart tak bisa melewatinya; (2) **gagal absorpsi = candidate Guanghuan hancur + Origin Heart hilang, slot selesai utuh** (menutup konflik C-02/Q-11). **Q-15 (baru):** kata kamu "exp cap + lvl baru bisa awaken" mencakup Awakening, tetapi catatan V18 di V19 mengecualikan Slot 1 awal — sementara saya ikuti kata kamu (Awakening juga butuh EXP MAX), 1 flag untuk membaliknya.
- **V17/V6 (24/11)** — sudah masuk Project; Istilah baru: Origin Core → **Origin Persona**, Origin Beast's Origin → **Origin Heart**. Mekanik tak berubah (menurut changelog V17). Katalog 108 nama + integrasi ke game = tugas terpisah, belum dikerjakan.
- Lainnya (Q-04 durasi hari, Q-05 BGM malam, Q-06 ritme, Q-07 bangunan, Q-08 nama "Spirit", Q-12/13) ada di Ledger §F; tidak memblokir HUD.

## Yang sudah dikerjakan di luar gerbang (karena kamu minta eksplisit)
Wallpaper animasi baru (14:23), bingkai menu utama (19:28), caption developer (19:29), dan sekarang **HUD + reskin menu dalam** (pesan 02:16). Semua dicatat sebagai pengecualian (D-072…077). **Semua uji = headless Chromium; belum ada uji perangkat, tidak ada APK.**
