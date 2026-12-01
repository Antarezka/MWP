# 04 — Game Design Document (GDD) — Merzkava Pocket RPG

**Status:** DRAFT · Berdasar keputusan terkonfirmasi ([Ledger](02_DECISION_CHANGE_LEDGER.md)); **bukan salinan V15**. Detail mekanik angka → V15 (rujukan `V15§n`). Persyaratan teruji → [PRD](05_PRD.md).

## 1. Visi & prinsip
RPG 2D offline, portrait layar penuh di Android, bernuansa kultivasi Timur (jp/cn/kr), dengan **auto-grind sebagai pengalaman utama** — pemain bisa menyerahkan pertarungan ke Automation tetapi tetap merasakan dunia hidup (air, cuaca, siang-malam, NPC). HUD wajib terbaca di mini-window. Prinsip: *offline-first, performa lebih penting daripada hiasan (V15 §25), UI tidak membocorkan hal yang belum ditemukan (V15 §14).*

## 2. Dunia & istilah (D-020)
Origin = manifestasi eksistensi karakter; Awakening membuka gerbang Nothingness → **cangkang Guanghuan kosong**; Origin **Beast** diambil lewat **Origin Devourer** dan diserap ke slot Guanghuan. Dilarang: Spirit Realm/Ring/Pressure/Martial Soul/Spirit Beast/Dark Vienna/warna usia.

## 3. Perjalanan pemain (progresi)
1. **Customization → Prologue (V3 O1) → Loading → Panduan UI (O3, waktu berhenti) → Tutorial tempur Lv 1 (O4) → Kepala Desa datang lewat jalur masuk akal (O5).**
2. Lv 1: EXP boleh naik tetapi tidak naik level; saat **bar EXP penuh (MAX)** Awakening dapat dijalankan (aturan owner 24/11, D-091; konflik teks V18 → C-17/Q-15) (rute: Independen 3 Xuan Gold 76 Xuan Silver / Subsidi Kekaisaran 10 Xuan Silver) → cangkang + Slot 1.
3. Dapatkan **Origin Heart** dari Origin Beast (Devourer) → **Absorpsi 1 hari in-game** (Satiety otomatis dikonsumsi; interupsi Aura Repulsion acak) → Lv 2, Guanghuan Initiate. **Gagal** (V19, D-092): *candidate Guanghuan* yang sedang diserap hancur, Origin Heart hilang, slot selesai utuh, HP near-death.
4. Slot 2–9 hanya terbuka bila **slot sebelumnya terisi + level cap realm (Lv 74/148/222/296/370/444/518/592) + bar EXP penuh (MAX EXP)** (V18/V19, D-091); Lv cap dengan EXP < MAX tidak cukup; Origin Heart tidak bisa menggantikan syarat. Lalu absorpsi sukses → Lv 1 realm berikutnya, … hingga Lv 666 (Primordial).
Lihat V19 §17–§22 (V15 historis), V3 MQ 01–12.

## 4. Karakter: stat, Meridian Web, kelas
- Level memberi 3 SP; node 6 SP; total 2 637 SP maksimum (R-07). Satu menu **Node System** berisi Meridian Web (V15 §21).
- Kelas aktif satu; tree menampilkan hanya kelas aktif; skill tetap terbuka walau ganti kelas; Ultimate hanya saat kelasnya aktif.
- Advanced Class: tidak ada UI sampai klu lengkap → siluet; tak ada notifikasi (V15 §14–15).

## 5. Pertempuran & perlengkapan
- **Auto-grind**: skill bergilir otomatis; indikator cahaya berputar pada frame skill (D-056); slot kosong punya frame kosong (D-055).
- **Feedback** (V15 §24): damage normal merah-putih; critical hitam-marun berpendar; deadly putih + aura ungu; kamera bergetar sesuai kekuatan, tak berlebihan; **bar HP mob tersembunyi** kecuali bertarung (D-054).
- **Level-gap** (D-052): mob jauh di bawah player → mudah ter-taunt/dipancing; player jauh di atas → mob kena fear dan damage terasa lebih besar. *Ambang numerik = usulan (PRD-MOB-006).*
- **Equipment** (V15 §26): 7 slot; penampilan karakter dikendalikan Skin System, bukan equipment; Regular Set < Lv 80; Specialist EQP ≥ Lv 80.

## 6. Dunia: area, mob, ekosistem
- Area **luas**; **area mob dipisah per bracket level**; tiap bracket 3–4 spesies dengan tier drop berbeda (D-051). 35 monster sheet owner = sumber spesies (Lv 1–32).
- Transisi: lewat gerbang/jalur nyata, tidak muncul di tengah peta kecuali portal (D-053, V3).
- Lv 80+: ekosistem lain (V15 §27): peran ekologis, pemimpin teritorial, party + NPC rekrut; loot bernilai sulit di-grind.

## 7. Lingkungan, air, waktu
- **Air tiga lapis** (V15 §23.3) — Surface/Volume/Waterbed; puddle memantulkan siluet & beriak saat diinjak; kedalaman terlihat (kaki tenggelam, melambat, riak searah gerak, hit beriak); sungai/kolam/laut **tak bisa dilewati** (D-043…045, 059).
- Awan: bayangan awan siang; malam terang & tak hujan: bayangan awan bulan; **danau memantulkan langit** (bintang/bulan/awan).
- **Siklus hari** mengikuti jam in-game (`clock.js`): pagi → sore → malam; cahaya & bayangan benar saat entitas melewati obor/api; BGM malam lebih pelan (D-065…067).
- Cuaca: gerimis/hujan/lebat/salju; musim sesuai lokasi (V15 §23.1–2).

## 8. Cerita & dialog
Rangka: V3 (opening, MQ 01–12, cabang A/B, E1–E2, C1–C3, SQ gadis Sect/pedagang/putri Serikat). Dialog **imersif** didelegasikan ke Claude. Presentasi dialog: bust kiri/kanan, getar saat bicara, redup saat lawan bicara; opsi = ketuk-1 pointer, ketuk-2 konfirmasi (D-032/033/061). NPC yang diajak bicara: outline tipis bercahaya + latar bokeh (D-064).

## 9. Minigame — Aura Repulsion (ritme)
Mekanik V15 dipertahankan (bubble bernomor, approach circle, Perfect/Great/Good/Bad/Miss, ambang lulus, gagal = item dicuri, absorpsi tak pause). Tambahan (D-068, menunggu Q-06): **waktu note diturunkan dari lagu** (beat/bass/melodi), **BPM & kesulitan** dari analisis, melodi bersambung = **jalur tahan (slider)**, difficulty naik per Guanghuan Realm (ekstrem realm 8–9; angka dikunci setelah playtest).

## 10. UI/UX
Layout portrait 340–460 px logis. **HUD**: gaya referensi owner (kuning/hitam bersudut); HP, Qi, **Satiety (di bawah Qi)**; **EXP tipis horizontal di bawah layar**; skill-slot dgn ikon unik per skill; peta; nama. Log kill/loot teks tanpa panel di kiri-bawah; tab quest fleksibel; popup loot di atas player (ikon+nama+tier, stroke rarity, ujung: level/jenis). Pointer 2 ketuk di **semua** menu.

## 11. Audio, waktu, performa
CRI ADX terpisah dari audio Pocket; BGM menu/day (Unfortunate Sleeping God)/beat1–5; BGM malam lebih pelan. Performa & opsi grafis → [SDD](06_SDD.md).

## 12. Di luar cakupan sekarang
Multiplayer ("MMORPG" di instruksi proyek = **offline** di sini), PvP, server, iklan, IAP.
