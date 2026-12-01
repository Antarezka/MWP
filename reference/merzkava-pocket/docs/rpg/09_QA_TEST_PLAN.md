# 09 — QA Test Plan & Test Report

**Aturan:** hasil hanya **PASS / FAIL / NOT TESTED / BLOCKED**. "PASS" hanya bila benar-benar dijalankan di lingkungan yang tertulis. Tiga tingkat bukti: `A` otomatis (skrip/unit) · `B` browser (Chromium headless / viewport emulasi) · `D` **perangkat fisik** (Tecno Spark Go 1). Chromium headless memakai render software → **tidak dipakai sebagai bukti performa**.
Viewport baku: 360×640, 390×844, 412×915, 460×960, mini-window 340×560.

## 1. Laporan uji yang sudah dijalankan (bukti nyata)
| ID | Terkait | Uji | Lingk. | Hasil | Catatan |
|---|---|---|---|---|---|
| TR-01 | PRD-SYS-001…003 | Smoke V15: awaken → origin → absorb | B | **PASS** (sesi sebelumnya; **perlu diulang** setelah gerbang EXP V19 — PRD-SYS-008/009) | Bukan uji statistik/regresi lengkap |
| TR-02 | PRD-MEN-001/002 | Render menu 390×844 & 412×915 (versi wallpaper baru, lalu versi frame) | B | **PASS** (tanpa error konsol) | Dua kali dijalankan setelah tiap perubahan |
| TR-03 | PRD-MEN-001 | WebP animasi benar-benar berganti frame (selisih piksel naik 0,015 → 0,125 dalam 1,3 s) | B | **PASS** | Gerak halus = sifat GIF asli (selisih rata-rata sangat kecil) |
| TR-04 | PRD-UI-001 (menu utama) | Ketuk tombol nonaktif → tak terjadi apa-apa; ketuk-1 "Options" → hanya pointer pindah; ketuk-2 → menu Opsi terbuka | B (Playwright touch) | **PASS** | Dialog: lihat TR-05 |
| TR-05 | PRD-UI-001 (dialog) | Pointer-konfirmasi dialog | — | **NOT TESTED** ulang di sesi ini | Ada di kode sejak sesi lama |
| TR-06 | PRD-WTR-001 | Air berlapis tampil; biaya ≈ +13 ms/frame | B (render software) | PASS visual · performa **bukan representatif** | `water.js` belum di-commit |
| TR-07 | PRD-MEN-002 | Caption "DEVELOPER · Tester" muat tanpa terpotong | B | **PASS** | Nama panjang → elipsis |
| TR-08 | semua | Perangkat Android, offline APK, CI | D | **NOT TESTED** | Tidak tersedia pada saya |

## 2. Rencana uji per persyaratan (ringkas; semua `NOT TESTED` sampai dijalankan)
| Test | Req | Prakondisi → langkah → hasil diharapkan | Lingk. |
|---|---|---|---|
| T-HUD-001 | HUD-001/002 | Mulai game di 5 viewport → ambil tangkapan → tak ada tumpang tindih kotak elemen; teks tak terpotong; owner menyetujui visual | B + owner |
| T-HUD-003 | HUD-003 | Set Satiety 100 → majukan jam 1 hari → nilai turun; setelah breakthrough laju turun lebih lambat; konsumsi item menaikkan | A |
| T-HUD-004 | HUD-004 | Posisi/tinggi bar EXP: bawah layar, ≤ 6 px, tak menimpa Satiety | A+B |
| T-HUD-005 | HUD-005 | 100 % skill → hash ikon unik; slot kosong = frame | A |
| T-HUD-006/007 | HUD-006/007 | Auto ON/OFF mengaktifkan cahaya; bar HP mob hilang 3 s setelah idle | B |
| T-UI-001 | UI-001 | Untuk **tiap menu**: ketuk-1 pindah, ketuk-2 konfirmasi; ketuk lain memindah | B |
| T-UI-002/003 | UI-002/003 | Quest 0/1/5/30 → tinggi ≤ batas, scroll per item; log teks tak menerima sentuhan | B |
| T-UI-004 | UI-004 | 6 rarity → warna stroke berbeda & kontras ≥ 4,5:1 | A |
| T-WTR-002…005 | WTR-002…005 | Injak puddle → pantulan & riak; masuk sungai → terblokir; dangkal → lambat 0,6–0,8× | A+B |
| T-DAY-001…005 | DAY-* | Majukan jam → warna berubah halus (< 8 %/s); obor → bayangan menjauhi; malam tak hujan → awan bulan & refleksi danau | B |
| T-CMB-001…003 | CMB-* | Tiga identitas damage; getar kembali ≤ 400 ms; popup dipool | B+A |
| T-MOB-001…003 | MOB-* | Tabel area: bracket tak tumpang tindih > 2; 3–4 spesies/area | A |
| T-WLD-001/002 | WLD-* | Spawn ≤ 2 ubin dari entrance; kamera diam di dead-zone | A+B |
| T-PLT-001 | PLT-001 | Blok jaringan → menu → game → simpan → lanjut OK; 0 request | B |
| T-PLT-002…006 | PLT-* | Benchmark: p50/p95/p99 pada preset Low/Med/High; memori; fallback | **D (owner)** |
| T-RHY-001…005 | RHY-* | Chart reprodusibel (hash sama untuk lagu sama); hold pada melodi sambung; jitter ≤ ±1 frame; timer absorpsi tetap jalan | A+B (+D) |
| T-AUD-001 | AUD-001 | Guard CI lulus; trek terputar | CI + **D** (BLOCKED lokal) |
| T-SYS-004 | SYS-004 | 6 path: 133 node, terhubung, graf berbeda; 798 total | A |
| T-SYS-006 | SYS-006 | 6/7 keping → 216 SP nonaktif, alokasi tersimpan; 7/7 → aktif kembali | A |

## 3. Regresi minimum tiap perubahan
Boot tanpa error konsol; menu utama → New Game → mulai → HUD tampil → pause → keluar; save/lanjut; mini-window; tidak ada request jaringan; fitur Pocket lain (Home, Daily Login, Floating Control) tak tersentuh (handoff).

## 4. Protokol uji perangkat untuk owner (Tecno Spark Go 1)
Dibuat saat BL-003 selesai: tombol "Benchmark" di Opsi menjalankan adegan stres baku 60 s per preset, lalu menampilkan & menyalin log teks (FPS rata-rata, p50/p95/p99 frame-time, memori JS). Owner mengirim log; **saya tidak akan mengklaim performa tanpa log itu**.
