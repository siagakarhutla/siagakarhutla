import { Router, Response } from 'express';
import { prisma } from '../services/prisma.js';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { dsManager, HotspotSeverity, HotspotStatus } from '../services/DataStructureManager.js';

export const hotspotsRouter = Router();

/** GET /api/hotspots - List all hotspots with node, region, reporter, and responder info */
hotspotsRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { status, assignedToMe } = req.query as { status?: string; assignedToMe?: string };
  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (assignedToMe === 'true' && req.user) {
    where.assignedResponderId = req.user.userId;
  }

  const hotspots = await prisma.hotspot.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: {
      node: { include: { region: true } },
      reporter: { select: { id: true, name: true } },
      assignedResponder: { select: { id: true, name: true, assignedPostId: true } },
    },
  });

  res.json({ hotspots });
});

/** GET /api/hotspots/nodes - List all 30 geospatial nodes with live telemetry status */
hotspotsRouter.get('/nodes', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  const snapshot = await dsManager.getFullStateSnapshot();
  res.json({
    nodes: snapshot.nodes,
    areaHealthPct: snapshot.areaHealthPct,
    regions: snapshot.tree,
  });
});

/** PATCH /api/hotspots/:id/status - Update hotspot status, responder, severity, or sensor telemetry */
hotspotsRouter.patch(
  '/:id/status',
  requireAuth,
  requireRole('admin', 'responder'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, assignedResponderId, severity, tempC, smokePpm, humidityPct, soilMoisturePct } = req.body as {
        status?: HotspotStatus;
        assignedResponderId?: string | null;
        severity?: HotspotSeverity;
        tempC?: number;
        smokePpm?: number;
        humidityPct?: number;
        soilMoisturePct?: number;
      };

      if (!status) {
        res.status(400).json({ error: 'Status baru wajib diisi.' });
        return;
      }

      const result = await dsManager.updateHotspotStatus({
        hotspotId: String(req.params.id),
        actorId: req.user!.userId,
        actorName: req.user!.name,
        newStatus: status,
        assignedResponderId,
        severity,
        description: typeof req.body.description === 'string' ? req.body.description : undefined,
        tempC: tempC !== undefined ? Number(tempC) : undefined,
        smokePpm: smokePpm !== undefined ? Number(smokePpm) : undefined,
        humidityPct: humidityPct !== undefined ? Number(humidityPct) : undefined,
        soilMoisturePct: soilMoisturePct !== undefined ? Number(soilMoisturePct) : undefined,
        actionType: status === 'padam' ? 'EXTINGUISH_HOTSPOT' : 'STATUS_CHANGE',
      });

      res.json(result);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Gagal memperbarui status hotspot.' });
    }
  },
);

/** DELETE /api/hotspots/:id - Admin delete incident record (write-through DB + Queue + LinkedList) */
hotspotsRouter.delete(
  '/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await dsManager.deleteHotspot(String(req.params.id));
      res.json(result);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Gagal menghapus data insiden.' });
    }
  },
);

/** GET /api/hotspots/patrol - Inspect Doubly Circular Linked List patrol state */
hotspotsRouter.get('/patrol', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.json(dsManager.patrolList.getSnapshot());
});

/** POST /api/hotspots/patrol/next - Advance patrol cursor clockwise (O(1)) */
hotspotsRouter.post(
  '/patrol/next',
  requireAuth,
  requireRole('admin', 'responder'),
  (_req: AuthenticatedRequest, res: Response) => {
    const result = dsManager.patrolList.nextPatrol();
    res.json({
      ...result,
      snapshot: dsManager.patrolList.getSnapshot(),
    });
  },
);

/** POST /api/hotspots/patrol/prev - Move patrol cursor counter-clockwise (O(1)) */
hotspotsRouter.post(
  '/patrol/prev',
  requireAuth,
  requireRole('admin', 'responder'),
  (_req: AuthenticatedRequest, res: Response) => {
    const result = dsManager.patrolList.prevPatrol();
    res.json({
      ...result,
      snapshot: dsManager.patrolList.getSnapshot(),
    });
  },
);
