import { Router, Response } from 'express';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { dsManager } from '../services/DataStructureManager.js';

export const simulationRouter = Router();

/** POST /api/simulation/telemetry - Send simulated ESP32 + LoRa + DHT22 + MQ-2/MQ-7 + Soil Moisture telemetry packet */
simulationRouter.post(
  '/telemetry',
  requireAuth,
  requireRole('admin', 'responder'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { nodeId, tempC, smokePpm, humidityPct, soilMoisturePct, description } = req.body as {
        nodeId?: string;
        tempC?: number;
        smokePpm?: number;
        humidityPct?: number;
        soilMoisturePct?: number;
        description?: string;
      };

      if (
        !nodeId ||
        tempC === undefined ||
        smokePpm === undefined ||
        humidityPct === undefined ||
        soilMoisturePct === undefined
      ) {
        res.status(400).json({
          error: 'nodeId, tempC, smokePpm, humidityPct, dan soilMoisturePct wajib diisi.',
        });
        return;
      }

      const result = await dsManager.applySensorTelemetry({
        nodeId,
        actorId: req.user!.userId,
        actorName: req.user!.name,
        tempC: Number(tempC),
        smokePpm: Number(smokePpm),
        humidityPct: Number(humidityPct),
        soilMoisturePct: Number(soilMoisturePct),
        description,
      });

      res.json({
        packet: {
          device: 'ESP32-WROOM-32',
          gateway: 'LoRa SX1278 (433MHz)',
          sensors: ['DHT22', 'MQ-2/MQ-7', 'Capacitive Soil Moisture v1.2'],
          nodeId,
          tempC: Number(tempC),
          smokePpm: Number(smokePpm),
          humidityPct: Number(humidityPct),
          soilMoisturePct: Number(soilMoisturePct),
          timestamp: new Date().toISOString(),
        },
        result,
      });
    } catch (error) {
      console.error('Telemetry error:', error);
      res.status(500).json({ error: 'Gagal memproses paket telemetri simulasi.' });
    }
  },
);

/** POST /api/simulation/quick-action - 1-click popup sensor test (fire / smoke / extinguish) */
simulationRouter.post(
  '/quick-action',
  requireAuth,
  requireRole('admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { nodeId, preset } = req.body as {
        nodeId?: string;
        preset?: 'kebakaran' | 'asap_tinggi' | 'siaga' | 'padam';
      };

      if (!nodeId || !preset) {
        res.status(400).json({ error: 'nodeId dan preset wajib diisi.' });
        return;
      }

      const presets = {
        kebakaran: { tempC: 61.5, smokePpm: 455, humidityPct: 19, soilMoisturePct: 16, description: 'Simulasi uji cepat: Kebakaran aktif terdeteksi.' },
        asap_tinggi: { tempC: 42.8, smokePpm: 285, humidityPct: 33, soilMoisturePct: 29, description: 'Simulasi uji cepat: Asap tebal / CO tinggi.' },
        siaga: { tempC: 35.4, smokePpm: 130, humidityPct: 44, soilMoisturePct: 40, description: 'Simulasi uji cepat: Peningkatan suhu status siaga.' },
        padam: { tempC: 24.6, smokePpm: 38, humidityPct: 70, soilMoisturePct: 72, description: 'Normalisasi sensor: Kondisi kembali aman/padam.' },
      };

      const cfg = presets[preset];
      const result = await dsManager.applySensorTelemetry({
        nodeId,
        actorId: req.user!.userId,
        actorName: req.user!.name,
        ...cfg,
      });

      res.json({ preset, nodeId, result });
    } catch (error) {
      res.status(500).json({ error: 'Gagal menjalankan aksi cepat simulasi.' });
    }
  },
);

/** POST /api/simulation/tick - Execute a single auto-simulation telemetry tick on a random monitor node */
simulationRouter.post(
  '/tick',
  requireAuth,
  requireRole('admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const vertices = dsManager.routeGraph.getVertices().filter((v) => v.type !== 'posko');
      const target = vertices[Math.floor(Math.random() * vertices.length)];
      const roll = Math.random();

      let tempC = 25 + Math.random() * 5;
      let smokePpm = 35 + Math.random() * 40;
      let humidityPct = 60 + Math.random() * 15;
      let soilMoisturePct = 58 + Math.random() * 18;

      if (roll > 0.72) {
        tempC = 51 + Math.random() * 14;
        smokePpm = 360 + Math.random() * 120;
        humidityPct = 18 + Math.random() * 10;
        soilMoisturePct = 12 + Math.random() * 10;
      } else if (roll > 0.45) {
        tempC = 39 + Math.random() * 9;
        smokePpm = 190 + Math.random() * 130;
        humidityPct = 30 + Math.random() * 12;
        soilMoisturePct = 24 + Math.random() * 12;
      }

      const result = await dsManager.applySensorTelemetry({
        nodeId: target.id,
        actorId: req.user!.userId,
        actorName: req.user!.name,
        tempC: Number(tempC.toFixed(1)),
        smokePpm: Math.round(smokePpm),
        humidityPct: Math.round(humidityPct),
        soilMoisturePct: Math.round(soilMoisturePct),
        description: `Auto-tick simulasi telemetri pada ${target.code} (${target.name}).`,
      });

      res.json({
        targetNode: target,
        tempC: Number(tempC.toFixed(1)),
        smokePpm: Math.round(smokePpm),
        humidityPct: Math.round(humidityPct),
        soilMoisturePct: Math.round(soilMoisturePct),
        result,
      });
    } catch (error) {
      res.status(500).json({ error: 'Gagal menjalankan tick simulasi otomatis.' });
    }
  },
);
