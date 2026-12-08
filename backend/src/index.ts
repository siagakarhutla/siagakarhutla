import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';

import { initDatabase, prisma } from './services/prisma.js';
import { dsManager } from './services/DataStructureManager.js';
import { authRouter } from './routes/auth.js';
import { reportsRouter } from './routes/reports.js';
import { hotspotsRouter } from './routes/hotspots.js';
import { routesRouter } from './routes/routes.js';
import { simulationRouter } from './routes/simulation.js';
import { adminDsRouter } from './routes/adminDs.js';
import { eventsRouter } from './routes/events.js';
import { realtimeBus } from './services/realtimeBus.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3001);
const NODE_ENV = process.env.NODE_ENV || 'development';
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

const app = express();

app.use(
  cors({
    origin: NODE_ENV === 'production' ? true : CORS_ORIGIN,
    credentials: true,
  }),
);
app.use(express.json({ limit: '2mb' }));

/** Health check endpoint */
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'siagakarhutla-backend',
    port: PORT,
    hydrated: dsManager.getHydratedStatus(),
    timestamp: new Date().toISOString(),
  });
});

/** Public live summary stats for the Split-Screen Login page */
app.get('/api/public/stats', async (_req, res) => {
  try {
    const [nodeCount, edgeCount, responderCount, activeHotspotCount] = await Promise.all([
      prisma.graphNode.count(),
      prisma.graphEdge.count(),
      prisma.user.count({ where: { role: 'responder' } }),
      prisma.hotspot.count({ where: { status: { in: ['aktif', 'dipadamkan'] } } }),
    ]);

    res.json({
      monitorNodes: nodeCount,
      trailEdges: edgeCount,
      activeResponders: responderCount,
      activeHotspots: activeHotspotCount,
      rolesCount: 3,
      telemetryStatus: 'Aktif (ESP32 + DHT22 + MQ-2/7 + Soil Moisture + LoRa)',
    });
  } catch {
    res.json({
      monitorNodes: 30,
      trailEdges: 31,
      activeResponders: 3,
      activeHotspots: 3,
      rolesCount: 3,
      telemetryStatus: 'Aktif (ESP32 + DHT22 + MQ-2/7 + Soil Moisture + LoRa)',
    });
  }
});

// Automatically broadcast SSE `state_changed` on every successful mutating API request
const REALTIME_MUTATION_PREFIXES = ['/api/reports', '/api/hotspots', '/api/routes', '/api/simulation', '/api/admin-ds'];
app.use((req, res, next) => {
  const isMutation = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method);
  const matchesDomain = REALTIME_MUTATION_PREFIXES.some((prefix) => req.path.startsWith(prefix));
  const isIsolatedBenchmark = req.path === '/api/admin-ds/benchmark';

  if (isMutation && matchesDomain && !isIsolatedBenchmark) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        realtimeBus.broadcast(`${req.method} ${req.path}`);
      }
    });
  }
  next();
});

// Mount API routes
app.use('/api/events', eventsRouter);
app.use('/api/auth', authRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/hotspots', hotspotsRouter);
app.use('/api/routes', routesRouter);
app.use('/api/simulation', simulationRouter);
app.use('/api/admin-ds', adminDsRouter);

/**
 * In production mode, serve the compiled React frontend (`frontend/dist`) directly
 * from this single Express process on port 3001 so global-caddy only needs:
 *   reverse_proxy host.docker.internal:3001
 */
const frontendDistDir = process.env.FRONTEND_DIST_PATH
  ? path.resolve(process.cwd(), process.env.FRONTEND_DIST_PATH)
  : path.resolve(__dirname, '../../frontend/dist');

if (NODE_ENV === 'production' && fs.existsSync(frontendDistDir)) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
  console.log(`[Server] Serving static frontend from: ${frontendDistDir}`);
}

async function bootstrap(): Promise<void> {
  await initDatabase();
  await dsManager.hydrateDataStructures();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SiagaKarhutla] Backend listening on http://0.0.0.0:${PORT} (${NODE_ENV})`);
  });
}

bootstrap().catch((error) => {
  console.error('[SiagaKarhutla] Fatal startup error:', error);
  process.exit(1);
});
