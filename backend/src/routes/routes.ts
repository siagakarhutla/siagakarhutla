import { Router, Response } from 'express';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { dsManager } from '../services/DataStructureManager.js';

export const routesRouter = Router();

/** GET /api/routes/graph - Return full graph vertices, edges (with trail polylines), and adjacency list */
routesRouter.get('/graph', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.json(dsManager.getGraphSnapshotWithGeometry());
});

/** GET /api/routes/optimize?start=TRT-00&end=PNC-ARJ - Compare Dijkstra, BFS, DFS & alternatives */
routesRouter.get('/optimize', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { start, end } = req.query as { start?: string; end?: string };
  if (!start || !end) {
    res.status(400).json({ error: 'Parameter start dan end wajib diisi.' });
    return;
  }

  const comparison = dsManager.optimizeRouteWithGeometry(start, end);
  res.json({
    start,
    end,
    ...comparison,
    blockedEdgeCount: dsManager.routeGraph.getEdges().filter((e) => e.isBlocked).length,
  });
});

/** GET /api/routes/nearest-responder?targetNodeId=LWG-03&busyResponderIds=id1,id2 - Select nearest available TRC post via Dijkstra */
routesRouter.get('/nearest-responder', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { targetNodeId, busyResponderIds } = req.query as {
      targetNodeId?: string;
      busyResponderIds?: string;
    };

    if (!targetNodeId) {
      res.status(400).json({ error: 'Parameter targetNodeId wajib diisi.' });
      return;
    }

    const busyIds = busyResponderIds
      ? busyResponderIds
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : [];

    const result = await dsManager.findNearestResponderRoute(targetNodeId, busyIds);
    res.json(result);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Gagal menghitung posko regu TRC terdekat.',
    });
  }
});

/** POST /api/routes/edges/toggle-block - Toggle road blockade (DB-first write-through) */
routesRouter.post(
  '/edges/toggle-block',
  requireAuth,
  requireRole('admin', 'responder'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { fromNodeId, toNodeId, isBlocked } = req.body as {
        fromNodeId?: string;
        toNodeId?: string;
        isBlocked?: boolean;
      };
      if (!fromNodeId || !toNodeId) {
        res.status(400).json({ error: 'fromNodeId dan toNodeId wajib diisi.' });
        return;
      }

      const edge = await dsManager.toggleEdgeBlockade(fromNodeId, toNodeId, isBlocked);
      res.json({
        edge,
        graph: dsManager.getGraphSnapshotWithGeometry(),
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Gagal mengubah status blokade jalan.' });
    }
  },
);

/** POST /api/routes/edges/unblock-all - Re-open all blocked roads */
routesRouter.post(
  '/edges/unblock-all',
  requireAuth,
  requireRole('admin', 'responder'),
  async (_req: AuthenticatedRequest, res: Response) => {
    const result = await dsManager.unblockAllEdges();
    res.json({
      ...result,
      graph: dsManager.getGraphSnapshotWithGeometry(),
    });
  },
);
