import { readFileSync } from 'node:fs';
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
  geometry: [number, number][];
}

interface TrailGeometriesDataset {
  source: string;
  nodeCount: number;
  edgeCount: number;
  nodes: NodeSeed[];
  edges: EdgeSeed[];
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

// 30 Geospatial Nodes (WGS84) & 31 Weighted Undirected Trail Edges aligned with OpenStreetMap & UPT Tahura Raden Soerjo
const trailDataset: TrailGeometriesDataset = JSON.parse(
  readFileSync(new URL('./data/trail-geometries.json', import.meta.url), 'utf-8'),
);

const GRAPH_NODES: NodeSeed[] = trailDataset.nodes;
const GRAPH_EDGES: EdgeSeed[] = trailDataset.edges;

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

  // 2. Seed 30 graph nodes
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

  // 3. Seed 31 graph edges with real OSM trail polylines and remove obsolete edges
  const validEdgePairs = new Set(GRAPH_EDGES.map((e) => `${e.fromNodeId}::${e.toNodeId}`));
  const existingEdges = await prisma.graphEdge.findMany({
    select: { id: true, fromNodeId: true, toNodeId: true },
  });
  for (const existing of existingEdges) {
    if (!validEdgePairs.has(`${existing.fromNodeId}::${existing.toNodeId}`)) {
      await prisma.graphEdge.delete({ where: { id: existing.id } });
    }
  }

  for (const edge of GRAPH_EDGES) {
    const geometryJson = JSON.stringify(edge.geometry);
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
        geometryJson,
      },
      create: {
        fromNodeId: edge.fromNodeId,
        toNodeId: edge.toNodeId,
        distanceKm: edge.distanceKm,
        roadCondition: edge.roadCondition,
        geometryJson,
        isBlocked: false,
      },
    });
  }
  console.log(`Seeded ${GRAPH_EDGES.length} graph edges with OSM polyline geometry.`);

  // 4. Seed demo users (3 primary roles + 3 additional TRC responders covering all 4 posts)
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

  // Normalize legacy Pos Tretes email if present from an older seed
  const legacyTretes = await prisma.user.findUnique({ where: { email: 'responder@siagakarhutla.id' } });
  const existingTretes = await prisma.user.findUnique({ where: { email: 'trc.tretes@siagakarhutla.id' } });
  if (legacyTretes && !existingTretes) {
    await prisma.user.update({
      where: { id: legacyTretes.id },
      data: { email: 'trc.tretes@siagakarhutla.id' },
    });
  }

  const responderTretes = await prisma.user.upsert({
    where: { email: 'trc.tretes@siagakarhutla.id' },
    update: {},
    create: {
      name: 'Regu TRC Alfa (Pos Tretes)',
      email: 'trc.tretes@siagakarhutla.id',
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

  await prisma.user.upsert({
    where: { email: 'trc.tambaksari@siagakarhutla.id' },
    update: {},
    create: {
      name: 'Regu TRC Delta (Pos Tambaksari)',
      email: 'trc.tambaksari@siagakarhutla.id',
      passwordHash: responderHash,
      role: 'responder',
      assignedPostId: 'TMB-00',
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
        assignedResponderId: null,
        severity: 'tinggi',
        status: 'aktif',
        tempC: 52.1,
        smokePpm: 365,
        humidityPct: 26,
        soilMoisturePct: 24,
        description: 'Asap tebal dan bara api terdeteksi di lereng Puncak Arjuno, menunggu pengerahan Regu TRC.',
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

    await prisma.hotspot.create({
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

    await prisma.hotspot.create({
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
          actionType: 'VERIFY_REPORT',
          prevStatus: 'menunggu',
          newStatus: 'aktif',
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
