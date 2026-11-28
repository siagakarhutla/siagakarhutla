import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

interface RegionSeed {
  id: string;
  name: string;
  level: 'provinsi' | 'kabupaten' | 'kecamatan' | 'blok_posko';
  parentId: string | null;
}

interface NodeSeed {
  id: string;
  code: string;
  name: string;
  type: 'posko' | 'persimpangan' | 'titik_pantau';
  regionId: string;
  latitude: number;
  longitude: number;
}

interface EdgeSeed {
  fromNodeId: string;
  toNodeId: string;
  distanceKm: number;
  roadCondition: string;
}

// 4-Level Administrative & Forest Block Hierarchy for Tahura Raden Soerjo (Arjuno-Welirang)
const REGIONS: RegionSeed[] = [
  // Level 1: Province
  { id: 'REG-JATIM', name: 'Jawa Timur', level: 'provinsi', parentId: null },

  // Level 2: Regencies / City
  { id: 'REG-MLG', name: 'Kabupaten Malang', level: 'kabupaten', parentId: 'REG-JATIM' },
  { id: 'REG-PSR', name: 'Kabupaten Pasuruan', level: 'kabupaten', parentId: 'REG-JATIM' },
  { id: 'REG-BTU', name: 'Kota Batu', level: 'kabupaten', parentId: 'REG-JATIM' },

  // Level 3: Districts
  { id: 'REG-LWG', name: 'Kecamatan Lawang', level: 'kecamatan', parentId: 'REG-MLG' },
  { id: 'REG-PWD', name: 'Kecamatan Purwodadi', level: 'kecamatan', parentId: 'REG-PSR' },
  { id: 'REG-PRG', name: 'Kecamatan Prigen', level: 'kecamatan', parentId: 'REG-PSR' },
  { id: 'REG-BMJ', name: 'Kecamatan Bumiaji', level: 'kecamatan', parentId: 'REG-BTU' },

  // Level 4: Forest Blocks / Trail Sectors
  { id: 'BLK-LWG', name: 'Blok Jalur Lawang (Wonorejo)', level: 'blok_posko', parentId: 'REG-LWG' },
  { id: 'BLK-TMB', name: 'Blok Jalur Tambaksari', level: 'blok_posko', parentId: 'REG-PWD' },
  { id: 'BLK-TRT', name: 'Blok Jalur Tretes', level: 'blok_posko', parentId: 'REG-PRG' },
  { id: 'BLK-PNC', name: 'Blok Punggung Arjuno–Welirang', level: 'blok_posko', parentId: 'REG-PRG' },
  { id: 'BLK-SBR', name: 'Blok Jalur Sumberbrantas (Cangar)', level: 'blok_posko', parentId: 'REG-BMJ' },
];

// 28 Geospatial Nodes (WGS84) extracted from official UPT Tahura Raden Soerjo trail maps
const GRAPH_NODES: NodeSeed[] = [
  // Via Lawang (6 nodes)
  { id: 'LWG-00', code: 'LWG-00', name: 'Pos Pendakian Lawang', type: 'posko', regionId: 'BLK-LWG', latitude: -7.80874, longitude: 112.65985 },
  { id: 'LWG-01', code: 'LWG-01', name: 'Pos 1 Wonosari', type: 'titik_pantau', regionId: 'BLK-LWG', latitude: -7.80228, longitude: 112.64270 },
  { id: 'LWG-02', code: 'LWG-02', name: 'Pos 2 Lincing', type: 'titik_pantau', regionId: 'BLK-LWG', latitude: -7.79196, longitude: 112.62162 },
  { id: 'LWG-03', code: 'LWG-03', name: 'Sabana', type: 'titik_pantau', regionId: 'BLK-LWG', latitude: -7.78811, longitude: 112.61056 },
  { id: 'LWG-04', code: 'LWG-04', name: 'Pos 3 Mahapena', type: 'titik_pantau', regionId: 'BLK-LWG', latitude: -7.78141, longitude: 112.61130 },
  { id: 'LWG-05', code: 'LWG-05', name: 'Pos 4 Gombes', type: 'titik_pantau', regionId: 'BLK-LWG', latitude: -7.77337, longitude: 112.60214 },

  // Via Tambaksari (8 nodes)
  { id: 'TMB-00', code: 'TMB-00', name: 'Pos Pendakian Tambaksari', type: 'posko', regionId: 'BLK-TMB', latitude: -7.78010, longitude: 112.64991 },
  { id: 'TMB-01', code: 'TMB-01', name: 'Pos 1 Guo Onto Boego', type: 'titik_pantau', regionId: 'BLK-TMB', latitude: -7.77794, longitude: 112.64346 },
  { id: 'TMB-02', code: 'TMB-02', name: 'Pos 2 Tampuono', type: 'titik_pantau', regionId: 'BLK-TMB', latitude: -7.77043, longitude: 112.63098 },
  { id: 'TMB-03', code: 'TMB-03', name: 'Pos 3 Eyang Sakri', type: 'titik_pantau', regionId: 'BLK-TMB', latitude: -7.76907, longitude: 112.62972 },
  { id: 'TMB-04', code: 'TMB-04', name: 'Pos 4 Eyang Semar', type: 'titik_pantau', regionId: 'BLK-TMB', latitude: -7.77159, longitude: 112.62252 },
  { id: 'TMB-05', code: 'TMB-05', name: 'Pos 5 Makhutoromo', type: 'titik_pantau', regionId: 'BLK-TMB', latitude: -7.77041, longitude: 112.62006 },
  { id: 'TMB-06', code: 'TMB-06', name: 'Pos 6 Candi Sepilar', type: 'titik_pantau', regionId: 'BLK-TMB', latitude: -7.76974, longitude: 112.61275 },
  { id: 'TMB-07', code: 'TMB-07', name: 'Pos 7 Jawa Dipa', type: 'titik_pantau', regionId: 'BLK-TMB', latitude: -7.76536, longitude: 112.61351 },

  // Via Tretes & Ridge (5 nodes)
  { id: 'TRT-00', code: 'TRT-00', name: 'Pos Pendakian Tretes', type: 'posko', regionId: 'BLK-TRT', latitude: -7.70438, longitude: 112.62720 },
  { id: 'TRT-01', code: 'TRT-01', name: 'Pos 1 Pet Bocor', type: 'titik_pantau', regionId: 'BLK-TRT', latitude: -7.70245, longitude: 112.62703 },
  { id: 'TRT-02', code: 'TRT-02', name: 'Pos 2 Kopkopan', type: 'titik_pantau', regionId: 'BLK-TRT', latitude: -7.72220, longitude: 112.61675 },
  { id: 'PNC-01', code: 'PNC-01', name: 'Pos 3 Camp Pondokan', type: 'persimpangan', regionId: 'BLK-PNC', latitude: -7.74342, longitude: 112.59487 },
  { id: 'PNC-02', code: 'PNC-02', name: 'Camp 2 Lembah Kijang', type: 'persimpangan', regionId: 'BLK-PNC', latitude: -7.75073, longitude: 112.59662 },

  // Via Sumberbrantas / Cangar (7 nodes)
  { id: 'SBR-00', code: 'SBR-00', name: 'Pos Pendakian Sumberbrantas', type: 'posko', regionId: 'BLK-SBR', latitude: -7.75756, longitude: 112.52940 },
  { id: 'SBR-01', code: 'SBR-01', name: 'Pos 1 Sumberbrantas', type: 'titik_pantau', regionId: 'BLK-SBR', latitude: -7.75463, longitude: 112.55094 },
  { id: 'SBR-02', code: 'SBR-02', name: 'Pos 2 Sumberbrantas', type: 'titik_pantau', regionId: 'BLK-SBR', latitude: -7.74908, longitude: 112.56174 },
  { id: 'SBR-03', code: 'SBR-03', name: 'Pos 3 Sumberbrantas', type: 'titik_pantau', regionId: 'BLK-SBR', latitude: -7.74597, longitude: 112.56962 },
  { id: 'SBR-04', code: 'SBR-04', name: 'Camp Lembah Lengkean', type: 'persimpangan', regionId: 'BLK-SBR', latitude: -7.74586, longitude: 112.57974 },
  { id: 'PNC-K1', code: 'PNC-K1', name: 'Puncak Kembar 1', type: 'persimpangan', regionId: 'BLK-SBR', latitude: -7.74296, longitude: 112.57805 },
  { id: 'PNC-K2', code: 'PNC-K2', name: 'Puncak Kembar 2', type: 'persimpangan', regionId: 'BLK-SBR', latitude: -7.74980, longitude: 112.58143 },

  // Summits (2 nodes)
  { id: 'PNC-ARJ', code: 'PNC-ARJ', name: 'Puncak Arjuno', type: 'persimpangan', regionId: 'BLK-PNC', latitude: -7.76454, longitude: 112.59292 },
  { id: 'PNC-WLR', code: 'PNC-WLR', name: 'Puncak Welirang', type: 'titik_pantau', regionId: 'BLK-PNC', latitude: -7.73089, longitude: 112.57491 },
];

// 29 Weighted Undirected Trail Edges (distance_km = Haversine * 1.25 mountain winding factor)
const GRAPH_EDGES: EdgeSeed[] = [
  // Via Lawang (6 edges)
  { fromNodeId: 'LWG-00', toNodeId: 'LWG-01', distanceKm: 2.53, roadCondition: 'Jalan tanah perkebunan' },
  { fromNodeId: 'LWG-01', toNodeId: 'LWG-02', distanceKm: 3.24, roadCondition: 'Setapak hutan menanjak' },
  { fromNodeId: 'LWG-02', toNodeId: 'LWG-03', distanceKm: 1.61, roadCondition: 'Setapak sabana terbuka' },
  { fromNodeId: 'LWG-03', toNodeId: 'LWG-04', distanceKm: 0.94, roadCondition: 'Setapak sabana–hutan' },
  { fromNodeId: 'LWG-04', toNodeId: 'LWG-05', distanceKm: 1.69, roadCondition: 'Setapak hutan pegunungan' },
  { fromNodeId: 'LWG-05', toNodeId: 'PNC-ARJ', distanceKm: 1.77, roadCondition: 'Jalur puncak berbatu' },

  // Via Tambaksari (8 edges)
  { fromNodeId: 'TMB-00', toNodeId: 'TMB-01', distanceKm: 0.94, roadCondition: 'Jalan makadam / setapak' },
  { fromNodeId: 'TMB-01', toNodeId: 'TMB-02', distanceKm: 2.01, roadCondition: 'Setapak hutan' },
  { fromNodeId: 'TMB-02', toNodeId: 'TMB-03', distanceKm: 0.26, roadCondition: 'Setapak landai' },
  { fromNodeId: 'TMB-03', toNodeId: 'TMB-04', distanceKm: 1.05, roadCondition: 'Setapak hutan menanjak' },
  { fromNodeId: 'TMB-04', toNodeId: 'TMB-05', distanceKm: 0.38, roadCondition: 'Setapak hutan' },
  { fromNodeId: 'TMB-05', toNodeId: 'TMB-06', distanceKm: 1.01, roadCondition: 'Setapak hutan' },
  { fromNodeId: 'TMB-06', toNodeId: 'TMB-07', distanceKm: 0.62, roadCondition: 'Setapak menanjak' },
  { fromNodeId: 'TMB-07', toNodeId: 'PNC-ARJ', distanceKm: 2.84, roadCondition: 'Jalur punggungan terjal' },

  // Via Tretes (3 edges)
  { fromNodeId: 'TRT-00', toNodeId: 'TRT-01', distanceKm: 0.27, roadCondition: 'Jalan berbatu awal' },
  { fromNodeId: 'TRT-01', toNodeId: 'TRT-02', distanceKm: 3.09, roadCondition: 'Jalur makadam menanjak' },
  { fromNodeId: 'TRT-02', toNodeId: 'PNC-01', distanceKm: 4.22, roadCondition: 'Jalur makadam curam' },

  // Via Sumberbrantas (4 edges)
  { fromNodeId: 'SBR-00', toNodeId: 'SBR-01', distanceKm: 2.99, roadCondition: 'Jalan ladang & hutan' },
  { fromNodeId: 'SBR-01', toNodeId: 'SBR-02', distanceKm: 1.68, roadCondition: 'Setapak hutan menanjak' },
  { fromNodeId: 'SBR-02', toNodeId: 'SBR-03', distanceKm: 1.17, roadCondition: 'Setapak punggungan' },
  { fromNodeId: 'SBR-03', toNodeId: 'SBR-04', distanceKm: 1.39, roadCondition: 'Setapak lembah' },

  // Summit Interconnections (8 edges)
  { fromNodeId: 'PNC-01', toNodeId: 'PNC-02', distanceKm: 1.04, roadCondition: 'Jalur datar lembah' },
  { fromNodeId: 'PNC-01', toNodeId: 'PNC-K1', distanceKm: 2.32, roadCondition: 'Jalur punggungan batu' },
  { fromNodeId: 'PNC-02', toNodeId: 'PNC-ARJ', distanceKm: 1.99, roadCondition: 'Jalur puncak menanjak' },
  { fromNodeId: 'PNC-02', toNodeId: 'PNC-K2', distanceKm: 2.10, roadCondition: 'Jalur lintas punggungan' },
  { fromNodeId: 'SBR-04', toNodeId: 'PNC-K1', distanceKm: 0.47, roadCondition: 'Setapak lereng Kembar 1' },
  { fromNodeId: 'SBR-04', toNodeId: 'PNC-K2', distanceKm: 0.60, roadCondition: 'Setapak lereng Kembar 2' },
  { fromNodeId: 'PNC-K1', toNodeId: 'PNC-WLR', distanceKm: 1.73, roadCondition: 'Jalur kawah berbatu' },
  { fromNodeId: 'PNC-K2', toNodeId: 'PNC-ARJ', distanceKm: 2.59, roadCondition: 'Jalur punggungan puncak' },
];

async function main(): Promise<void> {
  console.log('Seeding SiagaKarhutla database (Tahura Raden Soerjo)...');

  // 1. Seed 13 regions in top-down hierarchical order
  for (const region of REGIONS) {
    await prisma.region.upsert({
      where: { id: region.id },
      update: { name: region.name, level: region.level, parentId: region.parentId },
      create: region,
    });
  }
  console.log(`Seeded ${REGIONS.length} regions (4-level hierarchy).`);

  // 2. Seed 28 graph nodes
  for (const node of GRAPH_NODES) {
    await prisma.graphNode.upsert({
      where: { id: node.id },
      update: {
        code: node.code,
        name: node.name,
        type: node.type,
        regionId: node.regionId,
        latitude: node.latitude,
        longitude: node.longitude,
      },
      create: node,
    });
  }
  console.log(`Seeded ${GRAPH_NODES.length} graph nodes.`);

  // 3. Seed 29 graph edges
  for (const edge of GRAPH_EDGES) {
    await prisma.graphEdge.upsert({
      where: {
        fromNodeId_toNodeId: {
          fromNodeId: edge.fromNodeId,
          toNodeId: edge.toNodeId,
        },
      },
      update: {
        distanceKm: edge.distanceKm,
        roadCondition: edge.roadCondition,
      },
      create: {
        ...edge,
        isBlocked: false,
      },
    });
  }
  console.log(`Seeded ${GRAPH_EDGES.length} graph edges.`);

  // 4. Seed demo users (3 primary roles + 2 additional TRC responders for dispatch variety)
  const adminHash = await bcrypt.hash('admin123', 10);
  const responderHash = await bcrypt.hash('responder123', 10);
  const reporterHash = await bcrypt.hash('reporter123', 10);

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@siagakarhutla.id' },
    update: {},
    create: {
      name: 'Komandan Pusat SiagaKarhutla',
      email: 'admin@siagakarhutla.id',
      passwordHash: adminHash,
      role: 'admin',
      assignedPostId: 'TRT-00',
    },
  });

  const responderTretes = await prisma.user.upsert({
    where: { email: 'responder@siagakarhutla.id' },
    update: {},
    create: {
      name: 'Regu TRC Alfa (Pos Tretes)',
      email: 'responder@siagakarhutla.id',
      passwordHash: responderHash,
      role: 'responder',
      assignedPostId: 'TRT-00',
    },
  });

  const responderLawang = await prisma.user.upsert({
    where: { email: 'trc.lawang@siagakarhutla.id' },
    update: {},
    create: {
      name: 'Regu TRC Bravo (Pos Lawang)',
      email: 'trc.lawang@siagakarhutla.id',
      passwordHash: responderHash,
      role: 'responder',
      assignedPostId: 'LWG-00',
    },
  });

  const responderCangar = await prisma.user.upsert({
    where: { email: 'trc.cangar@siagakarhutla.id' },
    update: {},
    create: {
      name: 'Regu TRC Charlie (Pos Sumberbrantas)',
      email: 'trc.cangar@siagakarhutla.id',
      passwordHash: responderHash,
      role: 'responder',
      assignedPostId: 'SBR-00',
    },
  });

  const reporterUser = await prisma.user.upsert({
    where: { email: 'reporter@siagakarhutla.id' },
    update: {},
    create: {
      name: 'Warga Pelapor Arjuno',
      email: 'reporter@siagakarhutla.id',
      passwordHash: reporterHash,
      role: 'reporter',
      assignedPostId: null,
    },
  });

  console.log('Seeded demo accounts (admin, responder, reporter).');

  // 5. Seed initial hotspots only if table is empty (idempotent)
  const existingHotspots = await prisma.hotspot.count();
  if (existingHotspots === 0) {
    const now = new Date();
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000);

    const h1 = await prisma.hotspot.create({
      data: {
        nodeId: 'LWG-03',
        reporterId: reporterUser.id,
        assignedResponderId: responderLawang.id,
        severity: 'tinggi',
        status: 'aktif',
        tempC: 58.4,
        smokePpm: 420,
        humidityPct: 21,
        soilMoisturePct: 16,
        description: 'Titik api aktif terdeteksi di hamparan rumput kering Sabana Jalur Lawang.',
        createdAt: hoursAgo(4),
      },
    });

    const h2 = await prisma.hotspot.create({
      data: {
        nodeId: 'PNC-ARJ',
        reporterId: reporterUser.id,
        assignedResponderId: responderTretes.id,
        severity: 'tinggi',
        status: 'dipadamkan',
        tempC: 52.1,
        smokePpm: 365,
        humidityPct: 26,
        soilMoisturePct: 24,
        description: 'Asap tebal dan bara api di lereng Puncak Arjuno, Regu TRC Alfa sedang memadamkan.',
        createdAt: hoursAgo(3),
      },
    });

    const h3 = await prisma.hotspot.create({
      data: {
        nodeId: 'TMB-06',
        reporterId: reporterUser.id,
        assignedResponderId: responderTretes.id,
        severity: 'sedang',
        status: 'aktif',
        tempC: 41.2,
        smokePpm: 245,
        humidityPct: 35,
        soilMoisturePct: 31,
        description: 'Kadar asap meningkat di sekitar Pos 6 Candi Sepilar, potensi penyebaran semak.',
        createdAt: hoursAgo(2),
      },
    });

    const h4 = await prisma.hotspot.create({
      data: {
        nodeId: 'SBR-04',
        reporterId: reporterUser.id,
        assignedResponderId: null,
        severity: 'sedang',
        status: 'menunggu',
        tempC: 38.7,
        smokePpm: 190,
        humidityPct: 40,
        soilMoisturePct: 38,
        description: 'Laporan warga: kepulan asap tipis terlihat dari arah Camp Lembah Lengkean.',
        createdAt: hoursAgo(1.5),
      },
    });

    const h5 = await prisma.hotspot.create({
      data: {
        nodeId: 'TRT-02',
        reporterId: reporterUser.id,
        assignedResponderId: null,
        severity: 'rendah',
        status: 'menunggu',
        tempC: 35.2,
        smokePpm: 135,
        humidityPct: 46,
        soilMoisturePct: 44,
        description: 'Sensor mencatat kenaikan suhu permukaan di sekitar Pos 2 Kopkopan.',
        createdAt: hoursAgo(0.8),
      },
    });

    const h6 = await prisma.hotspot.create({
      data: {
        nodeId: 'PNC-02',
        reporterId: reporterUser.id,
        assignedResponderId: responderCangar.id,
        severity: 'sedang',
        status: 'padam',
        tempC: 25.4,
        smokePpm: 48,
        humidityPct: 67,
        soilMoisturePct: 68,
        description: 'Sisa perapian liar di Camp 2 Lembah Kijang telah berhasil dipadamkan dan didinginkan.',
        resolvedAt: hoursAgo(5),
        createdAt: hoursAgo(9),
      },
    });

    const h7 = await prisma.hotspot.create({
      data: {
        nodeId: 'LWG-02',
        reporterId: reporterUser.id,
        assignedResponderId: responderLawang.id,
        severity: 'rendah',
        status: 'padam',
        tempC: 24.8,
        smokePpm: 42,
        humidityPct: 70,
        soilMoisturePct: 72,
        description: 'Titik panas kecil di lereng Pos 2 Lincing sudah ditangani penuh.',
        resolvedAt: hoursAgo(26),
        createdAt: hoursAgo(30),
      },
    });

    // Seed initial activity logs with full 4-sensor & severity snapshots for Stack hydration
    await prisma.activityLog.createMany({
      data: [
        {
          hotspotId: h6.id,
          actorId: responderCangar.id,
          actionType: 'STATUS_CHANGE',
          prevStatus: 'dipadamkan',
          newStatus: 'padam',
          prevSeverity: 'sedang',
          newSeverity: 'sedang',
          prevTempC: 44.5,
          newTempC: 25.4,
          prevSmokePpm: 260,
          newSmokePpm: 48,
          prevHumidityPct: 34,
          newHumidityPct: 67,
          prevSoilMoisturePct: 30,
          newSoilMoisturePct: 68,
          createdAt: hoursAgo(5),
        },
        {
          hotspotId: h1.id,
          actorId: adminUser.id,
          actionType: 'VERIFY_REPORT',
          prevStatus: 'menunggu',
          newStatus: 'aktif',
          prevSeverity: 'tinggi',
          newSeverity: 'tinggi',
          prevTempC: 58.4,
          newTempC: 58.4,
          prevSmokePpm: 420,
          newSmokePpm: 420,
          prevHumidityPct: 21,
          newHumidityPct: 21,
          prevSoilMoisturePct: 16,
          newSoilMoisturePct: 16,
          createdAt: hoursAgo(3.5),
        },
        {
          hotspotId: h2.id,
          actorId: adminUser.id,
          actionType: 'DISPATCH_TRC',
          prevStatus: 'aktif',
          newStatus: 'dipadamkan',
          prevSeverity: 'tinggi',
          newSeverity: 'tinggi',
          prevTempC: 52.1,
          newTempC: 52.1,
          prevSmokePpm: 365,
          newSmokePpm: 365,
          prevHumidityPct: 26,
          newHumidityPct: 26,
          prevSoilMoisturePct: 24,
          newSoilMoisturePct: 24,
          createdAt: hoursAgo(2.5),
        },
        {
          hotspotId: h3.id,
          actorId: adminUser.id,
          actionType: 'VERIFY_REPORT',
          prevStatus: 'menunggu',
          newStatus: 'aktif',
          prevSeverity: 'sedang',
          newSeverity: 'sedang',
          prevTempC: 41.2,
          newTempC: 41.2,
          prevSmokePpm: 245,
          newSmokePpm: 245,
          prevHumidityPct: 35,
          newHumidityPct: 35,
          prevSoilMoisturePct: 31,
          newSoilMoisturePct: 31,
          createdAt: hoursAgo(1.8),
        },
        {
          hotspotId: h7.id,
          actorId: responderLawang.id,
          actionType: 'STATUS_CHANGE',
          prevStatus: 'dipadamkan',
          newStatus: 'padam',
          prevSeverity: 'rendah',
          newSeverity: 'rendah',
          prevTempC: 36.2,
          newTempC: 24.8,
          prevSmokePpm: 145,
          newSmokePpm: 42,
          prevHumidityPct: 44,
          newHumidityPct: 70,
          prevSoilMoisturePct: 38,
          newSoilMoisturePct: 72,
          createdAt: hoursAgo(26),
        },
      ],
    });

    console.log('Seeded 7 initial hotspots and 5 activity logs.');
  }

  console.log('Database seeding completed.');
}

main()
  .catch((error) => {
    console.error('Seed error:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
