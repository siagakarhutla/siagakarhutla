import { Router, Response } from 'express';
import { prisma } from '../services/prisma.js';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { dsManager, HotspotSeverity } from '../services/DataStructureManager.js';

export const reportsRouter = Router();

/** GET /api/reports/queue - Inspect FIFO ReportQueue */
reportsRouter.get('/queue', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.json(dsManager.reportQueue.getSnapshot());
});

/** POST /api/reports - Submit a new hotspot report (Reporter / Admin / Responder) */
reportsRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { nodeId, severity, description, tempC, smokePpm, humidityPct, soilMoisturePct } = req.body as {
      nodeId?: string;
      severity?: HotspotSeverity;
      description?: string;
      tempC?: number;
      smokePpm?: number;
      humidityPct?: number;
      soilMoisturePct?: number;
    };

    if (!nodeId || !severity || !description) {
      res.status(400).json({ error: 'Titik lokasi, tingkat keparahan, dan deskripsi wajib diisi.' });
      return;
    }

    const result = await dsManager.submitReport({
      nodeId,
      reporterId: req.user!.userId,
      severity,
      tempC,
      smokePpm,
      humidityPct,
      soilMoisturePct,
      description,
    });

    res.status(201).json({
      hotspot: result.hotspot,
      queueMetrics: result.metrics,
      queueSnapshot: dsManager.reportQueue.getSnapshot(),
    });
  } catch (error) {
    console.error('Submit report error:', error);
    res.status(500).json({ error: 'Gagal mengirim laporan hotspot.' });
  }
});

/** POST /api/reports/dequeue - Dequeue front report from FIFO queue and verify/dispatch */
reportsRouter.post(
  '/dequeue',
  requireAuth,
  requireRole('admin', 'responder'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { assignedResponderId } = req.body as { assignedResponderId?: string | null };
      const result = await dsManager.dequeueAndVerify(
        req.user!.userId,
        req.user!.name,
        assignedResponderId ?? null,
      );

      if (!result.item) {
        res.status(404).json({ error: 'Antrean laporan kosong.' });
        return;
      }

      res.json({
        dequeued: result.item,
        hotspot: result.hotspot,
        metrics: result.metrics,
        queueSnapshot: dsManager.reportQueue.getSnapshot(),
      });
    } catch (error) {
      console.error('Dequeue report error:', error);
      res.status(500).json({ error: 'Gagal memproses antrean laporan terdepan.' });
    }
  },
);

/** POST /api/reports/:id/verify - Verify a specific report and optionally assign a TRC unit */
reportsRouter.post(
  '/:id/verify',
  requireAuth,
  requireRole('admin', 'responder'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { assignedResponderId } = req.body as { assignedResponderId?: string | null };
      const nextStatus = assignedResponderId ? 'dipadamkan' : 'aktif';

      const result = await dsManager.updateHotspotStatus({
        hotspotId: String(req.params.id),
        actorId: req.user!.userId,
        actorName: req.user!.name,
        newStatus: nextStatus,
        assignedResponderId: assignedResponderId ?? null,
        actionType: assignedResponderId ? 'VERIFY_AND_DISPATCH' : 'VERIFY_REPORT',
      });

      res.json(result);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Gagal memverifikasi laporan.' });
    }
  },
);

/** PATCH /api/reports/:id - Edit a waiting report (owner reporter or admin) */
reportsRouter.patch('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { severity, description } = req.body as {
      severity?: HotspotSeverity;
      description?: string;
    };

    const result = await dsManager.updateWaitingReport({
      hotspotId: String(req.params.id),
      requesterId: req.user!.userId,
      requesterRole: req.user!.role,
      severity,
      description,
    });

    res.json({
      hotspot: result.hotspot,
      queueMetrics: result.queueMetrics,
      queueSnapshot: dsManager.reportQueue.getSnapshot(),
    });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Gagal memperbarui laporan.' });
  }
});

/** DELETE /api/reports/:id/cancel - Cancel waiting report (admin or owner reporter) */
reportsRouter.delete('/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetId = String(req.params.id);
    if (req.user!.role !== 'admin') {
      const existing = await prisma.hotspot.findUnique({ where: { id: targetId } });
      if (!existing || existing.reporterId !== req.user!.userId || existing.status !== 'menunggu') {
        res.status(403).json({ error: 'Anda hanya dapat membatalkan laporan milik sendiri yang masih menunggu.' });
        return;
      }
    }
    const result = await dsManager.cancelWaitingReport(targetId);
    res.json({ cancelled: result.item, metrics: result.metrics });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Gagal membatalkan laporan.' });
  }
});

/** GET /api/reports/my - Citizen personal report history */
reportsRouter.get('/my', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const reports = await prisma.hotspot.findMany({
    where: { reporterId: req.user!.userId },
    orderBy: { createdAt: 'desc' },
    include: {
      node: { include: { region: true } },
      assignedResponder: { select: { id: true, name: true } },
    },
  });
  res.json({ reports });
});

/** GET /api/reports/history - Incident & handling history for Reporter calendar and audit */
reportsRouter.get('/history', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  const [hotspots, logs] = await Promise.all([
    prisma.hotspot.findMany({
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: {
        node: { include: { region: true } },
        assignedResponder: { select: { id: true, name: true } },
      },
    }),
    prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: {
        actor: { select: { id: true, name: true, role: true } },
        hotspot: { include: { node: true } },
      },
    }),
  ]);

  res.json({ hotspots, logs });
});
