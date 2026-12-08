# Kontrak API SiagaKarhutla

Dokumen ini menjadi acuan resmi integrasi antara Backend (`Express + Prisma SQLite + 6 Struktur Data Murni`) dan Frontend (`React + Vite + Tailwind + Leaflet`).

- **Base URL Lokal:** `http://localhost:3001/api`
- **Base URL Produksi:** `https://siagakarhutla.azvylia.my.id/api`
- **Autentikasi:** `Authorization: Bearer <JWT_TOKEN>` untuk seluruh endpoint terproteksi.
- **Format Respons:** `application/json`

---

## 1. Kesehatan Sistem & Statistik Publik

| Method | Endpoint | Akses | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Publik | Memeriksa status server Express dan status *hydration* struktur data. |
| `GET` | `/api/public/stats` | Publik | Ringkasan jumlah titik pantau, regu TRC aktif, dan status telemetri untuk halaman Login. |

---

## 2. Autentikasi & Pengguna (`/api/auth`)

| Method | Endpoint | Akses | Body / Parameter | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Publik | `{ email, password }` | Masuk dan mengembalikan `{ token, user }`. |
| `POST` | `/api/auth/register` | Publik | `{ name, email, password }` | Registrasi akun warga baru (`role: reporter`). |
| `GET` | `/api/auth/me` | Login | — | Mengembalikan profil pengguna dari token JWT aktif. |
| `GET` | `/api/auth/responders` | Login | — | Daftar regu Tim Reaksi Cepat (`role: responder`) untuk penugasan. |

**Akun Demo Bawaan (`seed.ts`):**
- Admin: `admin@siagakarhutla.id` / `admin123`
- Regu TRC (Pos Tretes): `trc.tretes@siagakarhutla.id` / `responder123`
- Regu TRC (Pos Lawang): `trc.lawang@siagakarhutla.id` / `responder123`
- Regu TRC (Pos Sumberbrantas): `trc.cangar@siagakarhutla.id` / `responder123`
- Regu TRC (Pos Tambaksari): `trc.tambaksari@siagakarhutla.id` / `responder123`
- Warga / Pelapor: `reporter@siagakarhutla.id` / `reporter123`

---

## 3. Laporan & Antrean FIFO (`/api/reports`)

Seluruh operasi antrean menggunakan kelas murni `ReportQueue` (*singly linked-node* `head`/`tail`, kompleksitas $O(1)$) dengan pola *write-through* ke SQLite.

| Method | Endpoint | Akses | Body / Parameter | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/reports/queue` | Login | — | Mengembalikan snapshot `ReportQueue` (`front`, `items`, `metrics`, `logs`). |
| `POST` | `/api/reports` | Login | `{ nodeId, severity, description, tempC?, smokePpm?, humidityPct?, soilMoisturePct? }` | Menyimpan laporan ke SQLite (`menunggu`) lalu `enqueue` ke `ReportQueue`. |
| `POST` | `/api/reports/dequeue` | Admin, Responder | `{ assignedResponderId? }` | Memproses laporan paling depan (`FRONT`) secara FIFO, memperbarui DB, memasukkan ke `CircularHotspotLinkedList`, dan mencatat ke `ActivityUndoStack`. |
| `POST` | `/api/reports/:id/verify` | Admin, Responder | `{ assignedResponderId? }` | Memverifikasi laporan tertentu dan menugaskan regu TRC. |
| `DELETE` | `/api/reports/:id/cancel` | Admin | — | Membatalkan laporan berstatus `menunggu` dan mencatat metrik pembatalan. |
| `GET` | `/api/reports/my` | Login | — | Riwayat laporan pribadi milik pengguna yang sedang login. |
| `GET` | `/api/reports/history` | Login | — | Riwayat kejadian dan log penanganan Regu TRC (untuk Portal Warga). |

---

## 4. Hotspot, Titik Pantau, & Patroli Melingkar (`/api/hotspots`)

Mengelola daftar dinamis hotspot aktif pada `CircularHotspotLinkedList` (*Doubly Circular Linked List* dengan kursor `currentPatrol`).

| Method | Endpoint | Akses | Body / Parameter | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/hotspots` | Login | Query: `status?`, `assignedToMe?` | Daftar seluruh hotspot beserta relasi titik, wilayah, dan regu TRC. |
| `GET` | `/api/hotspots/nodes` | Login | — | Seluruh 30 titik pantau WGS84 beserta status visual, suhu, asap, dan Kesehatan Kawasan (%). |
| `PATCH` | `/api/hotspots/:id/status` | Admin, Responder | `{ status, assignedResponderId?, severity?, tempC?, smokePpm?, humidityPct?, soilMoisturePct? }` | Memperbarui status hotspot (`menunggu`/`aktif`/`dipadamkan`/`padam`) dan telemetri opsional secara DB-first lalu menyinkronkan Queue, Linked List, & Stack. |
| `GET` | `/api/hotspots/patrol` | Login | — | Snapshot `CircularHotspotLinkedList` termasuk `currentPatrol`, `headId`, dan `tailId`. |
| `POST` | `/api/hotspots/patrol/next` | Admin, Responder | — | Menggerakkan fokus Siklus Pemantauan Hotspot searah jarum jam (`currentPatrol.next`) dalam $O(1)$. |
| `POST` | `/api/hotspots/patrol/prev` | Admin, Responder | — | Membalik arah fokus Siklus Pemantauan Hotspot (`currentPatrol.prev`) dalam $O(1)$. |

---

## 5. Optimasi Rute Graf & Blokade Jalan (`/api/routes`)

Menggunakan kelas `RouteGraph` (*Adjacency List*) dan `MinPriorityQueue` (*Binary Min-Heap*).

| Method | Endpoint | Akses | Body / Parameter | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/routes/graph` | Login | — | Mengembalikan 30 simpul, 31 ruas (termasuk status `isBlocked` dan array polyline `geometry`), dan struktur `adjacencyList`. |
| `GET` | `/api/routes/optimize` | Login | Query: `start`, `end` | Membandingkan hasil **Dijkstra** ($O((V+E)\log V)$), **BFS** ($O(V+E)$), **DFS** ($O(V+E)$), dan jumlah jalur alternatif rekursif lengkap dengan `routeGeometry` (polyline gabungan jalur OSM), `stepCount`, dan `executionTimeMs`. |
| `GET` | `/api/routes/nearest-responder` | Login | Query: `targetNodeId`, `busyResponderIds?` (dipisah koma) | Menjalankan `RouteGraph.dijkstra` dari `assignedPostId` tiap regu `responder` yang sedang `Siaga` (`TRT-00`, `LWG-00`, `TMB-00`, `SBR-00`), memilih regu dengan `totalDistanceKm` terpendek (tie-breaker `hopCount` terkecil), serta mengembalikan `selectedResponder`, `route` (beserta `routeGeometry` & `pathDetails`), ringkasan perbandingan `candidates` tiap posko, atau `found: false` jika semua regu sibuk / jalur terblokir. |
| `POST` | `/api/routes/edges/toggle-block` | Admin, Responder | `{ fromNodeId, toNodeId, isBlocked? }` | Menutup/membuka ruas jalan akibat api/pohon tumbang (DB-first lalu memperbarui graf). |
| `POST` | `/api/routes/edges/unblock-all` | Admin, Responder | — | Membuka kembali seluruh ruas jalan yang sedang terblokir. |

---

## 6. Simulasi Perangkat Sensor Virtual (`/api/simulation`)

| Method | Endpoint | Akses | Body / Parameter | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/simulation/telemetry` | Admin, Responder | `{ nodeId, tempC, smokePpm, humidityPct, soilMoisturePct, description? }` | Mengirim paket telemetri simulasi ESP32 + LoRa SX1278 + DHT22 + MQ-2/MQ-7 + Capacitive Soil Moisture v1.2 dan memperbarui status titik pantau. |
| `POST` | `/api/simulation/quick-action` | Admin | `{ nodeId, preset }` | Preset 1-klik dari popup peta (`kebakaran`, `asap_tinggi`, `siaga`, `padam`). |
| `POST` | `/api/simulation/tick` | Admin | — | Menjalankan 1 siklus pembaruan telemetri otomatis dengan transisi status terjamin (*anti-no-op*, memicu anomali pada titik aman atau memulihkan titik aktif sambil melewati titik `posko` dan `dipadamkan`), mengembalikan `targetNode`, metrik sensor, `visualStatus`, `statusLabel`, dan `transition`. |

---

## 7. Panel Inspektor Struktur Data Admin (`/api/admin-ds`)

| Method | Endpoint | Akses | Body / Parameter | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/admin-ds/snapshot` | Login | — | Snapshot sinkronisasi dua arah lengkap untuk Posko Komando Admin (6 menu + seluruh 6 struktur data). |
| `POST` | `/api/admin-ds/stack/undo` | Admin | — | Operasi `pop()` pada `undoStack` (DB-first revert status, keparahan, dan 4 metrik sensor hotspot) lalu memindahkan aksi ke `redoStack`. |
| `POST` | `/api/admin-ds/stack/redo` | Admin | — | Operasi `redo()` dari `redoStack` kembali ke `undoStack` (DB-first menerapkan ulang status, keparahan, dan 4 metrik sensor). |
| `POST` | `/api/admin-ds/stack/clear` | Admin | — | Mengosongkan isi `undoStack` dan `redoStack` di memori. |
| `GET` | `/api/admin-ds/tree/aggregate` | Login | Query: `regionId` | Agregasi rekursif postorder total hotspot aktif dari daun hingga simpul target (`callCount`, `maxDepth`, `trace`). |
| `GET` | `/api/admin-ds/tree/urgent` | Login | Query: `regionId?` | Pencarian rekursif titik api paling mendesak berdasarkan skor keparahan dan sensor. |
| `GET` | `/api/admin-ds/tree/search` | Login | Query: `q` | Pencarian jalur akar $\rightarrow$ titik menggunakan DFS rekursif dengan pencatatan *backtracking*. |
| `POST` | `/api/admin-ds/tree/node` | Admin | `{ id, name, level, parentId }` | Menambah simpul wilayah baru pada `RegionTree` (DB-first). |
| `DELETE` | `/api/admin-ds/tree/node/:id` | Admin | — | Menghapus simpul wilayah non-akar dari `RegionTree` (DB-first). |
