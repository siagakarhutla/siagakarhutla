# SiagaKarhutla: Sistem Pemantauan Hotspot Kebakaran Lahan & Optimasi Rute Tim Reaksi Cepat

**SiagaKarhutla** adalah prototipe aplikasi web *multi-user* untuk pemantauan titik api (*hotspot*) kebakaran hutan dan lahan serta simulasi optimasi rute Tim Reaksi Cepat (TRC) berbasis data geospasial sekunder kawasan **Taman Hutan Raya (Tahura) Raden Soerjo / Lereng Gunung Arjuno–Welirang, Jawa Timur**.

Proyek ini dikembangkan untuk memenuhi Ujian Akhir Semester (UAS) mata kuliah **Struktur Data**, Program Studi **S1 Pendidikan Teknologi Informasi, Fakultas Teknik, Universitas Negeri Surabaya (UNESA)**.

- **Aplikasi Live:** `https://siagakarhutla.azvylia.my.id`
- **Repositori GitHub:** `https://github.com/siagakarhutla/siagakarhutla`
- **Keterkaitan SDGs:**
  - **SDG 13 (Penanganan Perubahan Iklim):** Mempercepat respons pemadaman awal untuk menekan emisi karbon akibat karhutla.
  - **SDG 15 (Ekosistem Daratan):** Melindungi keanekaragaman hayati dan tutupan hutan di lereng Arjuno–Welirang.

> **Catatan Ruang Lingkup Akademis:** Seluruh koordinat 30 posko/titik pantau/persimpangan dan 31 ruas jalur (beserta geometri polyline jalur) diselaraskan dari data vektor OpenStreetMap dengan acuan daftar pos dan sektor resmi UPT Tahura Raden Soerjo (*data sekunder geospasial*). Akun pengguna dan pembacaan telemetri sensor merupakan data simulasi anonim guna mendukung evaluasi algoritma struktur data tanpa melanggar privasi maupun UU ITE.

---

## Tim Pengembang

| Nama Lengkap | NIM |
| :--- | :--- |
| **Asfadavy Aulia Atmadja** | `25050974087` |
| **Aksin Nurhidayah** | `25050974083` |
| **Moch. Renaldhi Ardiansyah** | `25050974107` |

**Dosen Pengampu:** Muhammad Sonhaji Akbar, S.Pd., M.Kom.

---

## Implementasi 6 Struktur Data Murni (`backend/src/data-structures/`)

Seluruh struktur data dibangun sebagai *Abstract Data Type* (ADT) eksplisit di memori (tanpa mengganti logika dengan *query* SQL `ORDER BY`/`LIMIT` maupun `Array.shift()`) dengan pola sinkronisasi Write-Through (DB-First) ke SQLite WAL mode dan *hydration* deterministik saat startup:

| No | Struktur Data | Berkas & Kelas Utama | Peran Operasional | Kompleksitas Big-O |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Stack (LIFO)** | `Stack.ts` (`ActivityUndoStack`, `LinkedStack`) | Riwayat aksi Admin/TRC dengan fitur **Undo**, **Redo**, `clear()`, dan pintasan `Ctrl+Z`. | `push`/`pop`/`peek`: $O(1)$ |
| 2 | **Queue (FIFO)** | `Queue.ts` (`ReportQueue`) | Antrean verifikasi laporan warga/sensor menggunakan pointer `head`/`tail` + log terminal & metrik real-time. | `enqueue`/`dequeue`: $O(1)$ sejati |
| 3 | **Doubly Circular Linked List** | `LinkedList.ts` (`CircularHotspotLinkedList`) | Daftar dinamis hotspot aktif dan siklus patroli berulang dua arah (`nextPatrol`/`prevPatrol`) tersinkron dengan peta. | `insert`, `next/prevPatrol`: $O(1)$; `delete`: $O(n)$ |
| 4 | **General N-ary Tree** | `RegionTree.ts` (`RegionTree`, `RegionTreeNode`) | Hierarki 4 level wilayah administratif (`Provinsi` → `Kabupaten/Kota` → `Kecamatan` → `Blok/Posko`) hingga 30 node. | Traversal/pencarian: $O(n)$ |
| 5 | **Rekursif + Backtracking** | `RegionTree.ts` (`countActiveHotspots`, `findMostUrgentRecursive`, `searchPathRecursive`) | Agregasi total hotspot dari daun ke provinsi, pencarian prioritas mendesak, dan pelacakan jalur akar → titik (*backtracking*) dengan `callCount` & `maxDepth`. | Waktu: $O(n)$; Call stack: $O(h)$ |
| 6 | **Weighted Graph + Min-Heap** | `RouteGraph.ts`, `MinPriorityQueue.ts` | Jaringan 30 node & 31 edge berbobot panjang polyline riil (km) dengan **Dijkstra (Binary Min-Heap)**, **BFS**, **DFS**, penghitung jalur alternatif, pemisahan geometri polyline GIS (`geometryJson`), dan simulasi **blokade ruas jalan (`isBlocked`)**. | Dijkstra: $O((V+E)\log V)$; BFS/DFS: $O(V+E)$ |

---

## Fitur Utama Multi-Peran

1. **Halaman Login Split-Screen:** Ringkasan statistik sistem secara langsung di panel kiri, pemilih 3 peran interaktif + tombol "Isi akun demo untuk peran ini" di panel kanan.
2. **Warga / Pelapor (`reporter`):** Gauge kondisi wilayah, formulir pelaporan hotspot baru, banner status laporan aktif, kalender riwayat kejadian bulanan, dan daftar riwayat penanganan TRC.
3. **Tim Reaksi Cepat (`responder`):** Antarmuka ringkas beraksen oranye/amber, kinerja harian, kartu tugas bernomor dengan perbandingan rute Dijkstra/BFS/DFS, tombol cepat Sudah Dipadamkan, dan rotasi patroli.
4. **Admin / Pusat Komando (`admin`):** Ringkasan KPI & antrean laporan FIFO + Command Center 5 Tab dengan *two-way live sync*:
   - **Tab 1 – Peta Live View:** Layer Status/Suhu/Asap dengan aura dinamis & legenda adaptif, auto-simulasi, animasi relawan Regu TRC berjalan kaki + semprotan air/uap, ikon khusus Posko, penanda fokus Siklus Pemantauan Hotspot, uji sensor cepat di popup, dan tombol Undo cepat.
   - **Tab 2 – Perangkat & Simulasi:** Skematik interaktif virtual ESP32 + DHT22 + MQ-2/MQ-7 + Capacitive Soil Moisture v1.2 + LoRa SX1278, diorama lahan interaktif, preset skenario 1-klik, dan 4 slider real-time.
   - **Tab 3 – Titik Pantau / Posko:** Grid 30 node yang dapat dicari dan disaring.
   - **Tab 4 – Inspektor Struktur Data:** *Summary pill bar* + panel uji interaktif seluruh 6 struktur data lengkap dengan `stepCount`, `executionTimeMs` (`performance.now()`), dan kanvas graf klik-blokade.
   - **Tab 5 – Cara Kerja:** Alur 6 langkah sistem dan tabel pemetaan kompleksitas Big-O.

---

## Cara Menjalankan Secara Lokal

### Prasyarat
- Node.js `>= 18` (disarankan Node 20 LTS) & npm.

### 1. Konfigurasi Lingkungan & Backend
```bash
cp .env.example backend/.env
cd backend
npm install
npx prisma generate
npx prisma db push
npx prisma db seed
npm run test       # Menjalankan seluruh unit test Vitest (6 struktur data)
npm run dev        # Server berjalan di http://localhost:3001
```

### 2. Menjalankan Frontend (Terminal Terpisah)
```bash
cd frontend
npm install
npm run dev        # Aplikasi tersedia di http://localhost:5173
```

### 3. Build Produksi (Single Process pada Port 3001)
```bash
cd frontend && npm run build
cd ../backend && npm run build
NODE_ENV=production node dist/index.js
```
Pada mode produksi, backend melayani API `/api/*` sekaligus berkas statis `frontend/dist` pada port `3001` (dikelola PM2 *fork mode*, `instances: 1` melalui `ecosystem.config.cjs`).

---

## Skenario Pengujian Terverifikasi

| Skenario Uji | Struktur Data | Hasil yang Diharapkan |
| :--- | :--- | :--- |
| Ubah status 3 hotspot → Undo 2x → Redo 1x | Stack (`stack.test.ts`) | Urutan pengembalian sesuai LIFO; `redoStack` terisi saat Undo dan kosong kembali bila ada aksi baru. |
| Enqueue 3 laporan → Dequeue berurutan | Queue (`queue.test.ts`) | Laporan pertama masuk dilayani pertama (`FRONT → REAR`) dengan metrik dan log terminal tercatat. |
| Rotasi patroli 3 hotspot aktif + hapus HEAD | Linked List (`linkedList.test.ts`) | `nextPatrol()` & `prevPatrol()` berputar mulus kembali ke HEAD/TAIL tanpa error pointer. |
| Agregasi Provinsi & pencarian `Puncak Arjuno` | Tree & Rekursif (`treeRecursive.test.ts`) | Total hotspot teragregasi dari daun ke akar (4 level) dan jalur DFS mencatat *backtracking* cabang. |
| Rute `TRT-00 → PNC-ARJ` normal vs blokir `PNC-01 ↔ PNC-02` | Graph & Min-Heap (`graph.test.ts`) | Rute normal `10.61 km` (5 ruas) otomatis dialihkan ke `13.56 km` (7 ruas) melewati `PNC-K1 → SBR-04 → PNC-K2`. |

---

## Sumber Data Geospasial & Pustaka

1. **UPT Tahura Raden Soerjo (e-Simaksi):** 4 Peta Resmi Jalur Pendakian Gunung Arjuno–Welirang (*Via Lawang*, *Via Tambaksari*, *Via Tretes*, *Via Sumberbrantas*) — `https://sipenerang.tahurarsoerjo.com/`.
2. **Peta Dasar:** Peta Rupa Bumi Indonesia Skala 1:250.000 (Lembar 1508), SK Menhut `SK.395/Menhut-II/2011`, SK MenLHK `SK.6606/MENLHK-PKTL/KUH/PLA.2/10/2021`, serta kontributor OpenStreetMap.
3. **Pustaka Perangkat Lunak:** React, Vite, Tailwind CSS, Leaflet.js, Lucide React, Express.js, Prisma ORM (SQLite WAL), dan Vitest.
