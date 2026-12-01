# 05 — Product Requirements Document (PRD)

**Status:** DRAFT · semua ID di bawah berstatus **PLANNED** kecuali tertulis lain; **tidak ada** yang `VERIFIED` di perangkat. Pengujian → [09 QA](09_QA_TEST_PLAN.md) (ID `T-<ID>`). Sumber → [Ledger](02_DECISION_CHANGE_LEDGER.md).
**Prioritas:** P0 = tugas lama terpotong/blocker (dahulukan) · P1 = permintaan 22/11 inti · P2 = sistem V15/V3 · P3 = polish.
**Konvensi uji:** `B` = browser headless/emulasi · `D` = perangkat (Tecno Spark Go 1) · `A` = otomatis. Viewport uji logis: 360×640, 390×844, 412×915, 460×960, **mini-window 340×560**.
Kolom *Kondisi*: N=normal, E=tepi, X=gagal/kosong, L=loading.

## 1. Menu & input (PRD-MEN / PRD-UI)
| ID | Pri | Persyaratan (tujuan pemain → perilaku) | Kriteria penerimaan | Dep | Src |
|---|---|---|---|---|---|
| PRD-MEN-001 | P1 | Wallpaper menu = `d625b69a`, **beranimasi**, tidak beku | N: ≥3 frame berbeda dalam 3 s di viewport uji; X: bila WebP gagal dimuat, latar solid jade + judul/tombol tetap tampil (tanpa error); `B` | — | D-031/060 · **IU** |
| PRD-MEN-002 | P1 | Judul & tombol terbaca di atas wallpaper; tokoh tidak tertutup | Kotak pembatas tombol/judul tidak memotong kotak wajah tokoh di 5 viewport; tombol "Continue" nonaktif jika tak ada save (E) | MEN-001 | D-031 · IU |
| PRD-MEN-003 | P1 | Tidak ada gambar wallpaper lama di working tree/aset bundel | `git grep`/hash: `f7ca4fbf` tak ada; `A` | Q-02 | D-031 |
| PRD-UI-001 | P0 | **Semua** menu (main menu, pause, node, skill, equipment, opsi, dialog): ketuk-1 memindah pointer, ketuk-2 pada item yang sama mengonfirmasi | Uji: ketuk item A (pointer pindah, aksi **tidak** jalan); ketuk A lagi (aksi jalan); ketuk B (pointer pindah) — untuk tiap menu; `B` | — | D-032/061 · dialog IU |
| PRD-UI-002 | P1 | Tab quest fleksibel panjangnya, dibatasi tinggi maks; isi scroll mulus **per satu item** | N: 0,1,5,30 quest → tinggi sesuai, ≤ batas; E: >batas → scroll snap per item; X: 0 quest → "Tidak ada quest" tanpa area kosong besar; tidak menutupi >X % layar (angka usulan 35 %) | HUD | D-062 |
| PRD-UI-003 | P1 | Log kill/loot **teks saja, tanpa panel** di kiri-bawah; naik ke atas sampai batas tab quest | Maks N baris (usulan 6) memudar; tidak menimpa HUD; tidak menerima sentuhan (pointer-events none) | UI-002 | D-062 |
| PRD-UI-004 | P1 | Popup loot di atas player: ikon kecil + nama + tier; **stroke teks warna rarity**; ujung ada keterangan level/jenis | Rarity Common…Myth → 6 warna berbeda & kontras ≥ 4.5:1 terhadap latar; ≤ 3 popup bersamaan (antri); dipool | — | D-063 |
| PRD-UI-005 | P1 | NPC yang diajak bicara: outline bercahaya tipis; fokus kamera bokeh (latar kabur, NPC tajam) | Outline hanya pada NPC lawan bicara; hilang saat dialog selesai; opsi grafis dapat mematikan bokeh; biaya frame tercatat | GFX opsi | D-064 |
| PRD-UI-006 | P2 | Bust dialog: getar saat bicara; redup saat lawan bicara | Amplitudo getar ≤ 2 px logis; redup 15–30 %; posisi bust = **NEEDS VERIFICATION** (D-032) | — | D-033 · IU |

## 2. HUD (PRD-HUD) — P0
| ID | Persyaratan | Kriteria penerimaan | Src |
|---|---|---|---|
| PRD-HUD-001 | HUD mengikuti referensi owner (kuning/hitam bersudut): HP, Qi, nama, peta, slot skill | Persetujuan visual owner terhadap tangkapan layar 5 viewport (**keputusan owner**); `A`: tak ada tumpang tindih kotak elemen; teks tak terpotong | D-035 |
| PRD-HUD-002 | HUD tetap berfungsi di mini-window | 340×560: semua elemen tampil, target sentuh ≥ 40 px, tak ada scroll horizontal | D-011 |
| PRD-HUD-003 | **Satiety** bar di **bawah** bar Qi, berfungsi | y(Satiety) > y(Qi), sejajar; nilai turun seiring waktu in-game; laju turun **melambat** setelah tiap breakthrough (V15 §19); konsumsi makanan menaikkan; nilai 0 → status peringatan (efek di luar absorpsi = **Q-13**) | D-047 |
| PRD-HUD-004 | **EXP** = bar horizontal tipis di tepi bawah layar, terpisah dari HP/Qi | Tinggi ≤ 6 px logis, lebar penuh, di 12 px bawah; di level cap: EXP penuh → "MAX EXP — Breakthrough siap", EXP < MAX → "Level cap — kumpulkan EXP" (V19, D-091); tak menimpa Satiety | D-046 |
| PRD-HUD-005 | Slot skill: ikon **unik per skill**; slot kosong punya **frame kosong** | Tiap skill ber-id berbeda → hash ikon berbeda (`A`); slot kosong = frame, bukan area transparan | D-036/055 |
| PRD-HUD-006 | Mode auto punya **cahaya berputar** pada frame skill/penanda cocok, warna kuat sesuai konsep | Animasi aktif hanya saat auto ON; mati saat OFF; ≥ 30 fps pada Medium; opsi mematikan | D-056 |
| PRD-HUD-007 | Bar HP mob hanya tampil saat menyerang/diserang | Idle > 3 s → bar hilang; kena/menyerang → muncul; boss/sub boss bar besar tetap (task #20) | D-054 |

## 3. Pertempuran & feedback (PRD-CMB)
| ID | Pri | Persyaratan | Kriteria | Src |
|---|---|---|---|---|
| PRD-CMB-001 | P1 | Pop-up damage 3 identitas: normal (merah-putih), critical (hitam-marun berpendar), deadly (putih + aura ungu) | Tiga gaya berbeda terdeteksi di tangkapan layar; terbaca di 4 latar (siang/malam/air/gelap) | V15 §24 |
| PRD-CMB-002 | P1 | Layar bergetar saat memukul/dipukul, skala sesuai kekuatan | Amplitudo ringan < sedang < berat; kembali ke 0 ≤ 400 ms; tidak aktif terus-menerus; opsi "kurangi getar" | V15 §24, D-057 |
| PRD-CMB-003 | P1 | Popup dipool; hit simultan tetap terbaca | ≤ N aktif (usulan 24); tidak ada alokasi per-hit di profiler | V15 §25 |
| PRD-CMB-004 | P1 | Auto-grind: skill bergilir otomatis, pause saat HUD/menu | Uji 5 menit simulasi: ≥ 1 skill dipakai tiap CD; tidak macet | D-040 · IU |
| PRD-CMB-005 | P2 | Hit pada air memunculkan riak | Lihat WTR-006 | D-059 |

## 4. Mob, area, dunia (PRD-MOB / PRD-WLD)
| ID | Pri | Persyaratan | Kriteria | Src |
|---|---|---|---|---|
| PRD-MOB-001 | P1 | Area mob dipisah per **bracket level** | Tabel `areas`: tiap area punya `[lvMin,lvMax]`; tak ada tumpang tindih > 2 level antar area bersebelahan; `A` | D-051 |
| PRD-MOB-002 | P1 | Tiap bracket: **3–4 spesies** dengan **tier drop berbeda** | Tiap area 3 ≤ n ≤ 4 spesies; tabel drop berbeda per spesies; `A` | D-051 |
| PRD-MOB-003 | P1 | Area luas | Luas area ≥ 2× area saat ini (usulan; area home 28×42 ubin, zona 24×40); jalan dari gerbang ke mob terjauh ≥ N detik | D-050 |
| PRD-MOB-006 | P1 | **Player jauh di atas level mob** → mob terkena debuff **fear** dan damage terhadap mob **terasa lebih besar** | Usulan: selisih ≥ +10 → fear 100 % saat kena aggro + pengali damage; angka final = **keputusan owner/Claude**; diuji deterministik `A` | D-052 |
| PRD-MOB-007 | P1 | Selisih level besar → mob **mudah ter-taunt** ke player | **Arah selisih belum jelas** (→ Q-12); ditunda | D-052 |
| PRD-MOB-008 | P2 | Pola mob Lv 80+ per peran ekologis (bukan sekadar HP besar) | Tiap mob Lv 80+ punya `role`, `threat`, `territory`, `partyPressure`, `lootRelevance` | V15 §27.7 |
| PRD-WLD-001 | P1 | Transisi area melalui gerbang/jalur/portal; **tidak** muncul di tengah peta | Test: player muncul ≤ 2 ubin dari ubin entrance area tujuan; jalur NPC (mis. Kepala Desa) datang dari tepi area | D-053, V3 |
| PRD-WLD-002 | P1 | Kamera **tidak mengikuti gerak kecil**, mulus | Dead-zone (usulan 12 % lebar layar): gerak player di dalamnya → kamera diam (< 0,5 px); di luar → ease; tanpa jitter; `B` | D-058 |
| PRD-WLD-003 | P2 | Area Home & zona mob memuat entitas hanya dalam radius visibilitas (opsi) | Entitas di luar radius tidak di-update/digambar (hitungan draw call) | D-010 |

## 5. Air, lingkungan, waktu (PRD-WTR / PRD-DAY)
| ID | Pri | Persyaratan | Kriteria | Src |
|---|---|---|---|---|
| PRD-WTR-001 | P0 | Air 3 lapis (permukaan, volume, dasar) | `water.js` aktif di home + zona; tiap lapis dapat dimatikan terpisah (opsi) | V15 §23, D-042 · **IU** |
| PRD-WTR-002 | P0 | **Puddle memantulkan siluet player** | Pantulan terbalik vertikal, alfa 0,2–0,5, terdistorsi gelombang; hanya pada air bertipe puddle/danau tenang | D-043 |
| PRD-WTR-003 | P0 | Riak saat **diinjak** | Tiap langkah di air dangkal → riak melebar, arah sesuai gerak kaki; pooled | D-043/059 |
| PRD-WTR-004 | P0 | **Sungai/kolam/dalam tidak bisa diinjak** | Tile `DEEP`/`RIVER`/`POND` = blok tabrakan; player tidak bisa masuk; `A` | D-044 |
| PRD-WTR-005 | P0 | Air dangkal walkable: kaki **tenggelam**, **melambat** | Pengali kecepatan 0,6–0,8 (usulan); sprite dipotong di garis air | D-059 |
| PRD-WTR-006 | P1 | Hit di area air beriak | Efek riak pada titik hit | D-059 |
| PRD-DAY-001 | P1 | Siklus hari mengikuti jam in-game; sore & malam | Skor pencahayaan berubah halus; tak ada lompatan > 8 %/s; jam disimpan/dimuat | D-065 · jam IU |
| PRD-DAY-002 | P1 | Bayangan logis dari obor/api | Entitas dekat sumber cahaya punya bayangan menjauhi sumber; hanya malam/sore | D-065 |
| PRD-DAY-003 | P0 | **Bayangan awan** (siang) | Overlay bergerak lambat searah angin; mati saat hujan lebat/malam tak berbulan | D-045 |
| PRD-DAY-004 | P1 | Malam terang tak hujan: bayangan awan bulan; **danau memantulkan** bintang/bulan/awan | Tampak hanya malam + tak hujan; bulan di tempat sama dengan langit | D-066 |
| PRD-DAY-005 | P1 | BGM malam lebih pelan | Volume malam ≤ siang − 6 dB; transisi 2–4 s; (lebih lambat → Q-05) | D-067 |
| PRD-DAY-006 | P2 | Cuaca & musim per lokasi | Lihat V15 §23.1–2 | V15 |

## 6. Audio & ritme (PRD-AUD / PRD-RHY)
| ID | Pri | Persyaratan | Kriteria | Src |
|---|---|---|---|---|
| PRD-AUD-001 | P2 | Audio game via CRI ADX terpisah dari audio Pocket | Guard CI lulus (tanpa `new Audio(`, `AudioContext`, `<audio`…); channel 12; **butuh build native** | D-023 |
| PRD-AUD-002 | P2 | BGM day = Unfortunate Sleeping God; menu; beat1–5 | Trek ter-bundle, terputar di game; pause saat engine suspended | D-021 |
| PRD-RHY-001 | P2 | Beatmap diturunkan dari **analisis lagu** (beat, bass, melodi) → BPM & kesulitan | Skrip analisis reprodusibel; keluaran JSON ber-versi; 5 lagu × ≥ 9 tingkat | D-068 |
| PRD-RHY-002 | P2 | Tipe note: bubble (tap) untuk titik; **jalur tahan** untuk melodi bersambung | Melodi tanpa jeda ≥ N ms → jalur tahan; tidak ada bubble acak di tengah sustain | D-068 |
| PRD-RHY-003 | P2 | Jam acuan = waktu audio; kalibrasi offset di Opsi | Jitter penilaian ≤ ±1 frame; offset ±200 ms | SDD §6 |
| PRD-RHY-004 | P2 | Mekanik V15: Perfect/Great/Good/Bad/Miss, ambang lulus, gagal = item dicuri, absorpsi tak pause | Uji: timer absorpsi berjalan saat minigame aktif; Satiety tetap dipicu | V15 §19 |
| PRD-RHY-005 | P2 | Kesulitan naik per realm; realm 8–9 ekstrem | Parameter per realm terdokumen; **angka akhir setelah playtest** | V15 |

## 7. Platform, performa, opsi (PRD-PLT)
| ID | Pri | Persyaratan | Kriteria | Src |
|---|---|---|---|---|
| PRD-PLT-001 | P0 | Offline penuh | Tanpa jaringan: menu→game→simpan→lanjut OK; tak ada request jaringan (`B` blok jaringan) | D-010 |
| PRD-PLT-002 | P0 | Harness benchmark in-app (FPS, frame-time p50/p95/p99, memori) | Dapat dijalankan owner di Tecno; mengekspor log teks | ADR-001 |
| PRD-PLT-003 | P1 | Target: Tecno Spark Go 1 (Unisoc T615, Mali-G57 MP1, 4 GB, 720×1600) | **Usulan** p95 frame ≤ 22 ms (≥ 45 fps) pada preset Medium, adegan stres terdefinisi; **belum diukur** | D-010 |
| PRD-PLT-004 | P1 | Opsi grafis: kualitas Low/Med/High, partikel, bayangan, pantulan air, bokeh, cuaca, getar, radius visibilitas NPC/gerak, efek damage | Tiap opsi tersimpan & berdampak terukur | D-010 |
| PRD-PLT-005 | P1 | Fallback: bila FPS < ambang berkelanjutan, tawarkan turun preset | Pemicu setelah 10 s p95 > 30 ms | V15 §25 |
| PRD-PLT-006 | P1 | Memori | Aset ter-decode < 150 MB (usulan) pada Android Go 4 GB | R-17 |

## 8. Sistem V15 / V3 (PRD-SYS / PRD-STO) — P2
| ID | Persyaratan (rujuk) | Kriteria | Status |
|---|---|---|---|
| PRD-SYS-001 | Awakening: roll 1–100, mutasi 10 %, rute bayar (R-02/03) | Distribusi roll teruji statistik 10⁵ sampel; biaya tepat | IU |
| PRD-SYS-002 | Origin Devourer, Origin Parts, absorpsi (R-04/05) | Alur Lv 1 → absorpsi sukses → Lv 2; gagal → *candidate Guanghuan* hancur + Origin Heart hilang, **slot selesai utuh**, HP near-death (V19, D-092) | IU (smoke) → string/kode diselaraskan (BL-097) |
| PRD-SYS-003 | Satiety saat absorpsi: konsumsi otomatis; tanpa makanan → gagal 100 % | Uji unit | IU sebagian |
| PRD-SYS-004 | Meridian Web: 6 kelopak, topologi berbeda, 133 node/path, 6 SP | Tiap path: derajat/diameter/graf berbeda (`A`); semua node terhubung; 798 node total | PL (regenerasi) |
| PRD-SYS-005 | Kelas, Skill Tree kelas aktif, Ultimate (R-09) | Tab kelas lain tak tampil | IU sebagian |
| PRD-SYS-006 | Equipment 7 slot, Specialist 216 SP bersyarat 7/7 (R-10) | 6/7 → 216 SP nonaktif, node bersumber Specialist nonaktif, alokasi **tetap tersimpan** | PL |
| PRD-SYS-007 | Ekosistem Lv 80+ (R-12) | Katalog Lv 80+ terklasifikasi per peran | PL |
| PRD-SYS-008 | **Gerbang EXP**: Slot 2–9 butuh slot sebelumnya terisi + level cap + EXP MAX; Awakening butuh EXP MAX (D-091, C-17); Origin Heart tak melewati syarat | Uji unit: Lv cap & EXP < MAX → `canAbsorb` salah, UI tampil "EXP belum MAX"; EXP MAX & slot kosong → salah; ketiganya terpenuhi → benar; breakthrough mengurangi bank EXP dan menuju Lv 1 realm berikut; flag `REQUIRE_MAX_EXP_AWAKEN` membalik Awakening | PL |
| PRD-SYS-009 | Gagal absorpsi: candidate Guanghuan hancur, Origin Heart hilang, slot selesai tak berubah (D-092) | Uji unit: setelah `failAbsorb` slot 1…n−1 identik dengan sebelumnya; slot n kosong; HP near-death | PL |
| PRD-STO-001 | Opening O1–O5 & MQ 01–12 sesuai V3 | Checklist alur tiap node; dialog Guru **verbatim** (V3 O1) | PL |
| PRD-STO-002 | 96 NPC + 7 karakter tambahan + `ronin_mask` tampil dengan aset benar | 96 PNG NPC ada, tanpa teks/bayangan terpanggang | PL |

## 9. Aset (PRD-AST) — P1
| ID | Persyaratan | Kriteria |
|---|---|---|
| PRD-AST-001 | Bangunan **proper**, menyatu dengan gaya dunia (bukan tempelan) | Tiap bangunan punya footprint ubin, bayangan, y-sort benar; persetujuan visual owner |
| PRD-AST-002 | Referensi arsitektur dari internet didokumentasikan | Daftar tautan + catatan lisensi di `docs/rpg/assets-refs` (bukan salinan) |
| PRD-AST-003 | NPC dipotong dari 4 sheet | 96 PNG RGBA, label & bayangan terpanggang dihapus |
| PRD-AST-004 | Catatan lisensi font/aset (Noto Sans CJK OFL untuk `glyphs.js`) | `THIRD_PARTY_NOTICES.md` diperbarui sebelum komit |
