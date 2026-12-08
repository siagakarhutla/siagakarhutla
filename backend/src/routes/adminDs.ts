import { Router, Response } from 'express';
import { prisma } from '../services/prisma.js';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { dsManager } from '../services/DataStructureManager.js';
import { RegionLevel, RegionTreeNode } from '../data-structures/RegionTree.js';
import { runDataStructureBenchmarks } from '../services/benchmarkService.js';

export const adminDsRouter = Router();

/** GET /api/admin-ds/snapshot - Complete two-way live sync state for Admin Command Center */
adminDsRouter.get('/snapshot', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const snapshot = await dsManager.getFullStateSnapshot();
    res.json(snapshot);
  } catch (error) {
    console.error('Snapshot error:', error);
    res.status(500).json({ error: 'Gagal memuat snapshot struktur data.' });
  }
});

/** POST /api/admin-ds/stack/undo - Pop UndoStack & push to RedoStack (DB-first) */
adminDsRouter.post(
  '/stack/undo',
  requireAuth,
  requireRole('admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await dsManager.undoLastAction(req.user!.userId);
      if (!result.action) {
        res.status(404).json({ error: 'Stack Undo kosong.' });
        return;
      }
      res.json({
        ...result,
        stackSnapshot: dsManager.undoStack.getSnapshot(),
      });
    } catch (error) {
      res.status(500).json({ error: 'Gagal menjalankan operasi Undo.' });
    }
  },
);

/** POST /api/admin-ds/stack/redo - Pop RedoStack & push back to UndoStack (DB-first) */
adminDsRouter.post(
  '/stack/redo',
  requireAuth,
  requireRole('admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await dsManager.redoLastAction(req.user!.userId);
      if (!result.action) {
        res.status(404).json({ error: 'Stack Redo kosong.' });
        return;
      }
      res.json({
        ...result,
        stackSnapshot: dsManager.undoStack.getSnapshot(),
      });
    } catch (error) {
      res.status(500).json({ error: 'Gagal menjalankan operasi Redo.' });
    }
  },
);

/** POST /api/admin-ds/stack/clear - Clear in-memory Undo/Redo stacks */
adminDsRouter.post(
  '/stack/clear',
  requireAuth,
  requireRole('admin'),
  (_req: AuthenticatedRequest, res: Response) => {
    const metrics = dsManager.undoStack.clear();
    res.json({ metrics, stackSnapshot: dsManager.undoStack.getSnapshot() });
  },
);

/** GET /api/admin-ds/tree/aggregate?regionId=REG-JATIM - Recursive postorder aggregation */
adminDsRouter.get('/tree/aggregate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const regionId = (req.query.regionId as string) || 'REG-JATIM';
  const targetNode = dsManager.regionTree.findNode(regionId);
  if (!targetNode) {
    res.status(404).json({ error: `Simpul wilayah ${regionId} tidak ditemukan.` });
    return;
  }

  const summaries = await dsManager.buildNodeSummaries();
  const result = dsManager.regionTree.countActiveHotspots(targetNode, summaries);
  res.json(result);
});

/** GET /api/admin-ds/tree/urgent - Recursive search for most urgent hotspot */
adminDsRouter.get('/tree/urgent', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const regionId = (req.query.regionId as string) || 'REG-JATIM';
  const targetNode = dsManager.regionTree.findNode(regionId) ?? dsManager.regionTree.root;
  const summaries = await dsManager.buildNodeSummaries();
  const result = dsManager.regionTree.findMostUrgentRecursive(targetNode, summaries);
  res.json(result);
});

/** GET /api/admin-ds/tree/search?q=Sabana - Recursive DFS Backtracking path search */
adminDsRouter.get('/tree/search', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const query = String(req.query.q ?? '');
  if (!query.trim()) {
    res.status(400).json({ error: 'Parameter pencarian q wajib diisi.' });
    return;
  }
  const result = dsManager.regionTree.searchPathRecursive(query);
  res.json(result);
});

/** POST /api/admin-ds/tree/node - Add new child region node (DB-first write-through) */
adminDsRouter.post(
  '/tree/node',
  requireAuth,
  requireRole('admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id, name, level, parentId } = req.body as {
        id?: string;
        name?: string;
        level?: RegionLevel;
        parentId?: string;
      };

      if (!id || !name || !level || !parentId) {
        res.status(400).json({ error: 'id, name, level, dan parentId wajib diisi.' });
        return;
      }

      const normalizedId = id.trim().toUpperCase();
      const parentNode = dsManager.regionTree.findNode(parentId);
      if (!parentNode) {
        res.status(404).json({ error: 'Simpul induk tidak ditemukan pada RegionTree.' });
        return;
      }

      await prisma.$transaction(async (tx) => {
        await tx.region.create({
          data: { id: normalizedId, name: name.trim(), level, parentId },
        });
      });

      dsManager.regionTree.addChild(parentId, new RegionTreeNode(normalizedId, name.trim(), level));

      const summaries = await dsManager.buildNodeSummaries();
      res.status(201).json({ tree: dsManager.regionTree.toJSON(summaries) });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Gagal menambah simpul wilayah.' });
    }
  },
);

/** DELETE /api/admin-ds/tree/node/:id - Remove a custom leaf region node safely */
adminDsRouter.delete(
  '/tree/node/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const targetId = String(req.params.id);
      if (targetId === 'REG-JATIM') {
        res.status(400).json({ error: 'Simpul akar Provinsi tidak dapat dihapus.' });
        return;
      }

      const existing = await prisma.region.findUnique({
        where: { id: targetId },
        include: {
          _count: { select: { children: true, nodes: true } },
        },
      });

      if (!existing) {
        res.status(404).json({ error: `Simpul wilayah ${targetId} tidak ditemukan.` });
        return;
      }

      if (existing._count.children > 0 || existing._count.nodes > 0) {
        res.status(400).json({
          error:
            'Hanya simpul daun kosong tanpa sub-wilayah atau titik pantau yang dapat dihapus agar RegionTree dan RouteGraph tetap sinkron.',
        });
        return;
      }

      await prisma.$transaction(async (tx) => {
        await tx.region.delete({ where: { id: targetId } });
      });

      dsManager.regionTree.removeNode(targetId);
      const summaries = await dsManager.buildNodeSummaries();
      res.json({ tree: dsManager.regionTree.toJSON(summaries) });
    } catch (error) {
      res.status(400).json({ error: 'Gagal menghapus simpul wilayah.' });
    }
  },
);

/** POST /api/admin-ds/benchmark - Run empirical load benchmarks (N=50, 200, 1000) across all 6 ADTs */
adminDsRouter.post(
  '/benchmark',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { sizes } = req.body as { sizes?: number[] };
      const validSizes =
        Array.isArray(sizes) && sizes.length > 0
          ? sizes.filter((n) => typeof n === 'number' && Number.isFinite(n))
          : [50, 200, 1000];
      const report = runDataStructureBenchmarks(validSizes.length > 0 ? validSizes : [50, 200, 1000]);
      res.json(report);
    } catch (error) {
      res.status(500).json({ error: 'Gagal menjalankan benchmark struktur data.' });
    }
  },
);
