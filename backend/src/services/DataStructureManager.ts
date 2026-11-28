/**
 * Singleton DataStructureManager with Write-Through (DB-First) synchronization
 * between Prisma SQLite and all 6 in-memory pure data structures.
 *
 * Architecture guarantee:
 *  - Backend runs single-instance (PM2 fork mode, instances: 1).
 *  - Every state mutation succeeds inside a Prisma SQLite transaction FIRST
 *    before mutating any in-memory structure.
 *  - On server startup, `hydrateDataStructures()` rebuilds all in-memory
 *    structures deterministically from SQLite.
 */

import { prisma } from './prisma.js';
import { ActivityUndoStack, ActivitySnapshot } from '../data-structures/Stack.js';
import { ReportQueue, QueuedReport } from '../data-structures/Queue.js';
import { CircularHotspotLinkedList, ActiveHotspotNodeData } from '../data-structures/LinkedList.js';
import { RegionTree, RegionTreeNode, RegionLevel, NodeHotspotSummary } from '../data-structures/RegionTree.js';
import { RouteGraph } from '../data-structures/RouteGraph.js';

export type HotspotStatus = 'menunggu' | 'aktif' | 'dipadamkan' | 'padam';
export type HotspotSeverity = 'rendah' | 'sedang' | 'tinggi';

class DataStructureManager {
  public readonly undoStack = new ActivityUndoStack(100);
  public readonly reportQueue = new ReportQueue<QueuedReport>();
  public readonly patrolList = new CircularHotspotLinkedList();
  public readonly regionTree = new RegionTree();
  public readonly routeGraph = new RouteGraph();

  private latestTelemetry = new Map<
    string,
    { tempC: number; smokePpm: number; humidityPct: number; soilMoisturePct: number }
  >();

  private isHydrated = false;

  /** Deterministically rebuild all in-memory data structures from SQLite. */
  public async hydrateDataStructures(): Promise<void> {
    this.undoStack.clear();
    this.reportQueue.clear(true);
    this.patrolList.clear();
    this.routeGraph.clear();
    this.regionTree.root = null;

    // 1. Hydrate RegionTree (4 levels)
    const regions = await prisma.region.findMany({ orderBy: { id: 'asc' } });
    const levelOrder: Record<string, number> = {
      provinsi: 1,
      kabupaten: 2,
      kecamatan: 3,
      blok_posko: 4,
    };
    regions.sort((a, b) => (levelOrder[a.level] ?? 9) - (levelOrder[b.level] ?? 9));

    for (const r of regions) {
      const node = new RegionTreeNode(r.id, r.name, r.level as RegionLevel);
      if (!r.parentId) {
        this.regionTree.setRoot(node);
      } else {
        this.regionTree.addChild(r.parentId, node);
      }
    }

    // 2. Hydrate RouteGraph vertices & attach monitor nodes to RegionTree leaves
    const graphNodes = await prisma.graphNode.findMany({ orderBy: { code: 'asc' } });
    for (const gn of graphNodes) {
      this.routeGraph.addVertex({
        id: gn.id,
        code: gn.code,
        name: gn.name,
        type: gn.type as 'posko' | 'persimpangan' | 'titik_pantau',
        regionId: gn.regionId,
        latitude: gn.latitude,
        longitude: gn.longitude,
      });
      this.regionTree.attachMonitorNode(gn.regionId, {
        id: gn.id,
        code: gn.code,
        name: gn.name,
        type: gn.type,
      });
    }

    // 3. Hydrate RouteGraph edges (including isBlocked status)
    const graphEdges = await prisma.graphEdge.findMany();
    for (const edge of graphEdges) {
      this.routeGraph.addEdge(
        edge.fromNodeId,
        edge.toNodeId,
        edge.distanceKm,
        edge.roadCondition,
        edge.isBlocked,
        edge.id,
      );
    }

    // 4. Hydrate ReportQueue (hotspots with status = 'menunggu', ordered createdAt ASC)
    const waitingHotspots = await prisma.hotspot.findMany({
      where: { status: 'menunggu' },
      orderBy: { createdAt: 'asc' },
      include: { node: true, reporter: true },
    });
    for (const h of waitingHotspots) {
      this.reportQueue.enqueue(
        {
          id: h.id,
          nodeId: h.nodeId,
          nodeCode: h.node.code,
          nodeName: h.node.name,
          reporterId: h.reporterId,
          reporterName: h.reporter.name,
          severity: h.severity as HotspotSeverity,
          tempC: h.tempC,
          smokePpm: h.smokePpm,
          humidityPct: h.humidityPct,
          soilMoisturePct: h.soilMoisturePct,
          description: h.description,
          createdAt: h.createdAt.toISOString(),
        },
        true,
      );
    }

    // 5. Hydrate CircularHotspotLinkedList (status IN ('aktif', 'dipadamkan'))
    const activeHotspots = await prisma.hotspot.findMany({
      where: { status: { in: ['aktif', 'dipadamkan'] } },
      orderBy: { createdAt: 'asc' },
      include: { node: true, assignedResponder: true },
    });
    for (const h of activeHotspots) {
      this.patrolList.insert(this.toActiveNodeData(h));
    }

    // 6. Hydrate ActivityUndoStack from activity_logs (chronological oldest -> newest, last 50)
    const logs = await prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        actor: true,
        hotspot: { include: { node: true } },
      },
    });
    logs.reverse();
    for (const log of logs) {
      this.undoStack.push(
        {
          id: log.id,
          hotspotId: log.hotspotId,
          nodeId: log.hotspot.nodeId,
          nodeCode: log.hotspot.node.code,
          nodeName: log.hotspot.node.name,
          actorId: log.actorId,
          actorName: log.actor.name,
          actionType: log.actionType,
          prevStatus: log.prevStatus,
          newStatus: log.newStatus,
          timestamp: log.createdAt.toISOString(),
        },
        false,
      );
    }

    this.isHydrated = true;
    console.log(
      `[DataStructureManager] Hydrated: ${graphNodes.length} vertices, ${graphEdges.length} edges, ` +
        `${this.reportQueue.size()} queued reports, ${this.patrolList.size()} patrol hotspots, ` +
        `${this.undoStack.size()} undo actions.`,
    );
  }

  public getHydratedStatus(): boolean {
    return this.isHydrated;
  }

  private toActiveNodeData(h: {
    id: string;
    nodeId: string;
    severity: string;
    status: string;
    tempC: number;
    smokePpm: number;
    humidityPct: number;
    soilMoisturePct: number;
    assignedResponderId: string | null;
    updatedAt: Date;
    node: { code: string; name: string; regionId: string; latitude: number; longitude: number };
    assignedResponder?: { name: string } | null;
  }): ActiveHotspotNodeData {
    return {
      id: h.id,
      nodeId: h.nodeId,
      nodeCode: h.node.code,
      nodeName: h.node.name,
      regionId: h.node.regionId,
      latitude: h.node.latitude,
      longitude: h.node.longitude,
      severity: h.severity as HotspotSeverity,
      status: h.status as 'aktif' | 'dipadamkan',
      tempC: h.tempC,
      smokePpm: h.smokePpm,
      humidityPct: h.humidityPct,
      soilMoisturePct: h.soilMoisturePct,
      assignedResponderId: h.assignedResponderId,
      assignedResponderName: h.assignedResponder?.name ?? null,
      lastCheckedAt: h.updatedAt.toISOString(),
    };
  }

  /** Build live per-node hotspot summary map for RegionTree recursive operations. */
  public async buildNodeSummaries(): Promise<Map<string, NodeHotspotSummary>> {
    const [nodes, hotspots] = await Promise.all([
      prisma.graphNode.findMany(),
      prisma.hotspot.findMany({ where: { status: { in: ['menunggu', 'aktif', 'dipadamkan'] } } }),
    ]);

    const map = new Map<string, NodeHotspotSummary>();
    for (const n of nodes) {
      map.set(n.id, {
        nodeId: n.id,
        nodeCode: n.code,
        nodeName: n.name,
        activeCount: 0,
        waitingCount: 0,
        extinguishingCount: 0,
        maxSeverity: null,
        maxTempC: 24.5,
        maxSmokePpm: 35,
      });
    }

    const sevRank: Record<string, number> = { rendah: 1, sedang: 2, tinggi: 3 };

    for (const h of hotspots) {
      const entry = map.get(h.nodeId);
      if (!entry) continue;
      if (h.status === 'aktif') entry.activeCount += 1;
      if (h.status === 'menunggu') entry.waitingCount += 1;
      if (h.status === 'dipadamkan') entry.extinguishingCount += 1;
      if (h.tempC > entry.maxTempC) entry.maxTempC = h.tempC;
      if (h.smokePpm > entry.maxSmokePpm) entry.maxSmokePpm = h.smokePpm;

      const currentRank = entry.maxSeverity ? sevRank[entry.maxSeverity] : 0;
      const candidateRank = sevRank[h.severity] ?? 0;
      if (candidateRank >= currentRank) {
        entry.maxSeverity = h.severity as HotspotSeverity;
        entry.urgentHotspotId = h.id;
      }
    }

    return map;
  }

  /** Write-Through: Create a new citizen/sensor report and enqueue into ReportQueue. */
  public async submitReport(params: {
    nodeId: string;
    reporterId: string;
    severity: HotspotSeverity;
    tempC?: number;
    smokePpm?: number;
    humidityPct?: number;
    soilMoisturePct?: number;
    description: string;
  }) {
    const defaultTemp = params.severity === 'tinggi' ? 56 : params.severity === 'sedang' ? 42 : 34;
    const defaultSmoke = params.severity === 'tinggi' ? 390 : params.severity === 'sedang' ? 220 : 120;
    const defaultHum = params.severity === 'tinggi' ? 22 : params.severity === 'sedang' ? 36 : 48;
    const defaultSoil = params.severity === 'tinggi' ? 18 : params.severity === 'sedang' ? 32 : 45;

    const created = await prisma.$transaction(async (tx) => {
      return tx.hotspot.create({
        data: {
          nodeId: params.nodeId,
          reporterId: params.reporterId,
          severity: params.severity,
          status: 'menunggu',
          tempC: params.tempC ?? defaultTemp,
          smokePpm: params.smokePpm ?? defaultSmoke,
          humidityPct: params.humidityPct ?? defaultHum,
          soilMoisturePct: params.soilMoisturePct ?? defaultSoil,
          description: params.description,
        },
        include: { node: true, reporter: true },
      });
    });

    const metrics = this.reportQueue.enqueue({
      id: created.id,
      nodeId: created.nodeId,
      nodeCode: created.node.code,
      nodeName: created.node.name,
      reporterId: created.reporterId,
      reporterName: created.reporter.name,
      severity: created.severity as HotspotSeverity,
      tempC: created.tempC,
      smokePpm: created.smokePpm,
      humidityPct: created.humidityPct,
      soilMoisturePct: created.soilMoisturePct,
      description: created.description,
      createdAt: created.createdAt.toISOString(),
    });

    return { hotspot: created, metrics };
  }

  /** Write-Through: Dequeue front report from ReportQueue, verify in DB, push to PatrolList & Stack. */
  public async dequeueAndVerify(actorId: string, actorName: string, assignedResponderId?: string | null) {
    const front = this.reportQueue.front();
    if (!front) {
      return { item: null, hotspot: null, metrics: { stepCount: 1, executionTimeMs: 0 } };
    }

    const nextStatus: HotspotStatus = assignedResponderId ? 'dipadamkan' : 'aktif';

    const { updated, log } = await prisma.$transaction(async (tx) => {
      const updatedHotspot = await tx.hotspot.update({
        where: { id: front.id },
        data: {
          status: nextStatus,
          assignedResponderId: assignedResponderId ?? null,
        },
        include: { node: true, assignedResponder: true },
      });
      const createdLog = await tx.activityLog.create({
        data: {
          hotspotId: front.id,
          actorId,
          actionType: assignedResponderId ? 'DEQUEUE_DISPATCH' : 'DEQUEUE_VERIFY',
          prevStatus: 'menunggu',
          newStatus: nextStatus,
        },
      });
      return { updated: updatedHotspot, log: createdLog };
    });

    const dequeued = this.reportQueue.dequeue();
    this.patrolList.insert(this.toActiveNodeData(updated));
    this.undoStack.push({
      id: log.id,
      hotspotId: updated.id,
      nodeId: updated.nodeId,
      nodeCode: updated.node.code,
      nodeName: updated.node.name,
      actorId,
      actorName,
      actionType: log.actionType,
      prevStatus: 'menunggu',
      newStatus: nextStatus,
      timestamp: log.createdAt.toISOString(),
    });

    return { item: dequeued.item, hotspot: updated, metrics: dequeued.metrics };
  }

  /** Write-Through: Update hotspot status (and optionally assign responder or update telemetry). */
  public async updateHotspotStatus(params: {
    hotspotId: string;
    actorId: string;
    actorName: string;
    newStatus: HotspotStatus;
    assignedResponderId?: string | null;
    severity?: HotspotSeverity;
    tempC?: number;
    smokePpm?: number;
    humidityPct?: number;
    soilMoisturePct?: number;
    actionType?: string;
  }) {
    const existing = await prisma.hotspot.findUnique({
      where: { id: params.hotspotId },
      include: { node: true },
    });
    if (!existing) {
      throw new Error('Hotspot tidak ditemukan.');
    }

    const { updated, log } = await prisma.$transaction(async (tx) => {
      const nextHotspot = await tx.hotspot.update({
        where: { id: params.hotspotId },
        data: {
          status: params.newStatus,
          assignedResponderId:
            params.assignedResponderId !== undefined
              ? params.assignedResponderId
              : existing.assignedResponderId,
          severity: params.severity ?? existing.severity,
          tempC: params.tempC ?? (params.newStatus === 'padam' ? 25.0 : existing.tempC),
          smokePpm: params.smokePpm ?? (params.newStatus === 'padam' ? 40 : existing.smokePpm),
          humidityPct: params.humidityPct ?? (params.newStatus === 'padam' ? 68 : existing.humidityPct),
          soilMoisturePct:
            params.soilMoisturePct ?? (params.newStatus === 'padam' ? 70 : existing.soilMoisturePct),
          resolvedAt: params.newStatus === 'padam' ? new Date() : null,
        },
        include: { node: true, assignedResponder: true },
      });

      const createdLog = await tx.activityLog.create({
        data: {
          hotspotId: existing.id,
          actorId: params.actorId,
          actionType: params.actionType ?? 'STATUS_CHANGE',
          prevStatus: existing.status,
          newStatus: params.newStatus,
        },
      });

      return { updated: nextHotspot, log: createdLog };
    });

    // Sync in-memory structures after DB commit
    if (existing.status === 'menunggu' && params.newStatus !== 'menunggu') {
      this.reportQueue.removeById(existing.id, false);
    }

    if (params.newStatus === 'aktif' || params.newStatus === 'dipadamkan') {
      this.patrolList.insert(this.toActiveNodeData(updated));
    } else {
      this.patrolList.delete(existing.id);
    }

    const stackMetrics = this.undoStack.push({
      id: log.id,
      hotspotId: updated.id,
      nodeId: updated.nodeId,
      nodeCode: updated.node.code,
      nodeName: updated.node.name,
      actorId: params.actorId,
      actorName: params.actorName,
      actionType: log.actionType,
      prevStatus: existing.status,
      newStatus: params.newStatus,
      prevSeverity: existing.severity,
      newSeverity: updated.severity,
      timestamp: log.createdAt.toISOString(),
    });

    return { hotspot: updated, stackMetrics };
  }

  /** Write-Through: Cancel a waiting report in DB and remove from ReportQueue. */
  public async cancelWaitingReport(hotspotId: string) {
    const existing = await prisma.hotspot.findUnique({ where: { id: hotspotId } });
    if (!existing) throw new Error('Laporan tidak ditemukan.');

    await prisma.$transaction(async (tx) => {
      await tx.hotspot.delete({ where: { id: hotspotId } });
    });

    const removed = this.reportQueue.removeById(hotspotId, true);
    this.patrolList.delete(hotspotId);
    return removed;
  }

  /** Write-Through: Undo latest action on Stack (DB-first revert, then pop to redoStack). */
  public async undoLastAction(actorId: string) {
    const top: ActivitySnapshot | null = this.undoStack.peek();
    if (!top) {
      return { action: null, metrics: { stepCount: 1, executionTimeMs: 0 } };
    }

    const revertStatus = (top.prevStatus ?? 'menunggu') as HotspotStatus;

    const updated = await prisma.$transaction(async (tx) => {
      const exists = await tx.hotspot.findUnique({ where: { id: top.hotspotId } });
      if (!exists) return null;

      const reverted = await tx.hotspot.update({
        where: { id: top.hotspotId },
        data: {
          status: revertStatus,
          severity: top.prevSeverity ?? exists.severity,
          resolvedAt: revertStatus === 'padam' ? new Date() : null,
        },
        include: { node: true, reporter: true, assignedResponder: true },
      });

      await tx.activityLog.create({
        data: {
          hotspotId: top.hotspotId,
          actorId,
          actionType: 'UNDO_ACTION',
          prevStatus: top.newStatus,
          newStatus: revertStatus,
        },
      });

      return reverted;
    });

    const popped = this.undoStack.pop();

    if (updated) {
      if (revertStatus === 'menunggu') {
        this.patrolList.delete(updated.id);
        this.reportQueue.enqueue({
          id: updated.id,
          nodeId: updated.nodeId,
          nodeCode: updated.node.code,
          nodeName: updated.node.name,
          reporterId: updated.reporterId,
          reporterName: updated.reporter.name,
          severity: updated.severity as HotspotSeverity,
          tempC: updated.tempC,
          smokePpm: updated.smokePpm,
          humidityPct: updated.humidityPct,
          soilMoisturePct: updated.soilMoisturePct,
          description: updated.description,
          createdAt: updated.createdAt.toISOString(),
        });
      } else if (revertStatus === 'aktif' || revertStatus === 'dipadamkan') {
        this.reportQueue.removeById(updated.id, false);
        this.patrolList.insert(this.toActiveNodeData(updated));
      } else {
        this.patrolList.delete(updated.id);
        this.reportQueue.removeById(updated.id, false);
      }
    }

    return { action: popped.action, hotspot: updated, metrics: popped.metrics };
  }

  /** Write-Through: Redo most recently undone action (DB-first re-apply, then move to undoStack). */
  public async redoLastAction(actorId: string) {
    const redoTop = this.undoStack.peekRedo();
    if (!redoTop) {
      return { action: null, metrics: { stepCount: 1, executionTimeMs: 0 } };
    }

    const reapplyStatus = redoTop.newStatus as HotspotStatus;

    const updated = await prisma.$transaction(async (tx) => {
      const exists = await tx.hotspot.findUnique({ where: { id: redoTop.hotspotId } });
      if (!exists) return null;

      const reapplied = await tx.hotspot.update({
        where: { id: redoTop.hotspotId },
        data: {
          status: reapplyStatus,
          severity: redoTop.newSeverity ?? exists.severity,
          resolvedAt: reapplyStatus === 'padam' ? new Date() : null,
        },
        include: { node: true, reporter: true, assignedResponder: true },
      });

      await tx.activityLog.create({
        data: {
          hotspotId: redoTop.hotspotId,
          actorId,
          actionType: 'REDO_ACTION',
          prevStatus: redoTop.prevStatus,
          newStatus: reapplyStatus,
        },
      });

      return reapplied;
    });

    const redone = this.undoStack.redo();

    if (updated) {
      if (reapplyStatus === 'aktif' || reapplyStatus === 'dipadamkan') {
        this.reportQueue.removeById(updated.id, false);
        this.patrolList.insert(this.toActiveNodeData(updated));
      } else if (reapplyStatus === 'menunggu') {
        this.patrolList.delete(updated.id);
      } else {
        this.patrolList.delete(updated.id);
      }
    }

    return { action: redone.action, hotspot: updated, metrics: redone.metrics };
  }

  /** Write-Through: Toggle road edge blockade in SQLite first, then RouteGraph. */
  public async toggleEdgeBlockade(fromNodeId: string, toNodeId: string, forceState?: boolean) {
    const edgeRecord = await prisma.graphEdge.findFirst({
      where: {
        OR: [
          { fromNodeId, toNodeId },
          { fromNodeId: toNodeId, toNodeId: fromNodeId },
        ],
      },
    });

    if (!edgeRecord) {
      throw new Error(`Ruas jalan ${fromNodeId} <-> ${toNodeId} tidak ditemukan.`);
    }

    const nextBlocked = typeof forceState === 'boolean' ? forceState : !edgeRecord.isBlocked;

    await prisma.$transaction(async (tx) => {
      await tx.graphEdge.update({
        where: { id: edgeRecord.id },
        data: { isBlocked: nextBlocked },
      });
    });

    return this.routeGraph.toggleEdgeBlock(fromNodeId, toNodeId, nextBlocked);
  }

  /** Write-Through: Re-open all blocked edges in SQLite and RouteGraph. */
  public async unblockAllEdges() {
    await prisma.$transaction(async (tx) => {
      await tx.graphEdge.updateMany({
        where: { isBlocked: true },
        data: { isBlocked: false },
      });
    });
    const reopenedCount = this.routeGraph.unblockAllEdges();
    return { reopenedCount };
  }

  /** Write-Through: Simulate ESP32 sensor telemetry packet for a node. */
  public async applySensorTelemetry(params: {
    nodeId: string;
    actorId: string;
    actorName: string;
    tempC: number;
    smokePpm: number;
    humidityPct: number;
    soilMoisturePct: number;
    description?: string;
  }) {
    // Persist latest live telemetry reading in memory so safe/normal readings also reflect on Live Map
    this.latestTelemetry.set(params.nodeId, {
      tempC: params.tempC,
      smokePpm: params.smokePpm,
      humidityPct: params.humidityPct,
      soilMoisturePct: params.soilMoisturePct,
    });

    // Classify sensor packet into severity and operational status
    let severity: HotspotSeverity = 'rendah';
    let targetStatus: HotspotStatus = 'padam';

    if (params.tempC >= 50 || params.smokePpm >= 350) {
      severity = 'tinggi';
      targetStatus = 'aktif';
    } else if (params.tempC >= 38 || params.smokePpm >= 180) {
      severity = 'sedang';
      targetStatus = 'aktif';
    } else if (params.tempC >= 33 || params.smokePpm >= 110 || (params.soilMoisturePct <= 25 && params.tempC >= 30)) {
      severity = 'rendah';
      targetStatus = 'menunggu';
    }

    const existing = await prisma.hotspot.findFirst({
      where: { nodeId: params.nodeId, status: { in: ['menunggu', 'aktif', 'dipadamkan'] } },
      orderBy: { createdAt: 'desc' },
      include: { node: true },
    });

    if (existing) {
      return this.updateHotspotStatus({
        hotspotId: existing.id,
        actorId: params.actorId,
        actorName: params.actorName,
        newStatus: targetStatus,
        severity,
        tempC: params.tempC,
        smokePpm: params.smokePpm,
        humidityPct: params.humidityPct,
        soilMoisturePct: params.soilMoisturePct,
        actionType: 'SENSOR_TELEMETRY',
      });
    }

    // If normal/safe and no active hotspot, just return telemetry summary
    if (targetStatus === 'padam') {
      return {
        hotspot: null,
        status: 'aman',
        tempC: params.tempC,
        smokePpm: params.smokePpm,
        humidityPct: params.humidityPct,
        soilMoisturePct: params.soilMoisturePct,
      };
    }

    const { created, log } = await prisma.$transaction(async (tx) => {
      const h = await tx.hotspot.create({
        data: {
          nodeId: params.nodeId,
          reporterId: params.actorId,
          severity,
          status: targetStatus,
          tempC: params.tempC,
          smokePpm: params.smokePpm,
          humidityPct: params.humidityPct,
          soilMoisturePct: params.soilMoisturePct,
          description:
            params.description ??
            `Telemetri sensor ESP32 + LoRa: Suhu ${params.tempC}°C, Asap/CO ${params.smokePpm} ppm, Kelembapan Udara ${params.humidityPct}%, Kelembapan Tanah ${params.soilMoisturePct}%.`,
        },
        include: { node: true, reporter: true, assignedResponder: true },
      });

      const l = await tx.activityLog.create({
        data: {
          hotspotId: h.id,
          actorId: params.actorId,
          actionType: 'SENSOR_TELEMETRY',
          prevStatus: 'padam',
          newStatus: targetStatus,
        },
      });
      return { created: h, log: l };
    });

    if (targetStatus === 'menunggu') {
      this.reportQueue.enqueue({
        id: created.id,
        nodeId: created.nodeId,
        nodeCode: created.node.code,
        nodeName: created.node.name,
        reporterId: created.reporterId,
        reporterName: created.reporter.name,
        severity,
        tempC: created.tempC,
        smokePpm: created.smokePpm,
        humidityPct: created.humidityPct,
        soilMoisturePct: created.soilMoisturePct,
        description: created.description,
        createdAt: created.createdAt.toISOString(),
      });
    } else {
      this.patrolList.insert(this.toActiveNodeData(created));
    }

    this.undoStack.push({
      id: log.id,
      hotspotId: created.id,
      nodeId: created.nodeId,
      nodeCode: created.node.code,
      nodeName: created.node.name,
      actorId: params.actorId,
      actorName: params.actorName,
      actionType: 'SENSOR_TELEMETRY',
      prevStatus: 'padam',
      newStatus: targetStatus,
      timestamp: log.createdAt.toISOString(),
    });

    return { hotspot: created };
  }

  /** Build complete live state snapshot for two-way sync between MapView and AdminDSInspector. */
  public async getFullStateSnapshot() {
    const summaries = await this.buildNodeSummaries();
    const [hotspots, responders] = await Promise.all([
      prisma.hotspot.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          node: { include: { region: true } },
          reporter: { select: { id: true, name: true, email: true } },
          assignedResponder: { select: { id: true, name: true, email: true, assignedPostId: true } },
        },
      }),
      prisma.user.findMany({
        where: { role: 'responder' },
        select: { id: true, name: true, email: true, assignedPostId: true },
      }),
    ]);

    const graphSnapshot = this.routeGraph.getSnapshot();
    const nodesWithTelemetry = graphSnapshot.vertices.map((v) => {
      const s = summaries.get(v.id);
      const activeHotspot = hotspots.find(
        (h) => h.nodeId === v.id && (h.status === 'aktif' || h.status === 'dipadamkan' || h.status === 'menunggu'),
      );

      let visualStatus: 'kebakaran' | 'asap_tinggi' | 'siaga' | 'ditangani' | 'aman' = 'aman';
      if (activeHotspot) {
        if (activeHotspot.status === 'dipadamkan') {
          visualStatus = 'ditangani';
        } else if (activeHotspot.severity === 'tinggi' || activeHotspot.tempC >= 50) {
          visualStatus = 'kebakaran';
        } else if (activeHotspot.smokePpm >= 180 || activeHotspot.severity === 'sedang') {
          visualStatus = 'asap_tinggi';
        } else {
          visualStatus = 'siaga';
        }
      }

      const latest = this.latestTelemetry.get(v.id);
      return {
        ...v,
        visualStatus,
        tempC: activeHotspot?.tempC ?? latest?.tempC ?? s?.maxTempC ?? 24.5,
        smokePpm: activeHotspot?.smokePpm ?? latest?.smokePpm ?? s?.maxSmokePpm ?? 35,
        humidityPct: activeHotspot?.humidityPct ?? latest?.humidityPct ?? 68,
        soilMoisturePct: activeHotspot?.soilMoisturePct ?? latest?.soilMoisturePct ?? 64,
        activeHotspotId: activeHotspot?.id ?? null,
        activeHotspotStatus: activeHotspot?.status ?? null,
        severity: activeHotspot?.severity ?? null,
        assignedResponderId: activeHotspot?.assignedResponderId ?? null,
        assignedResponderName: activeHotspot?.assignedResponder?.name ?? null,
      };
    });

    const safeCount = nodesWithTelemetry.filter((n) => n.visualStatus === 'aman').length;
    const areaHealthPct = nodesWithTelemetry.length
      ? Math.round((safeCount / nodesWithTelemetry.length) * 100)
      : 100;

    return {
      summaryPills: {
        stackSize: this.undoStack.size(),
        stackRedoSize: this.undoStack.redoSize(),
        queueSize: this.reportQueue.size(),
        linkedListSize: this.patrolList.size(),
        treeLevels: 4,
        treeLeaves: this.regionTree.countLeaves(),
        graphVertices: graphSnapshot.vertexCount,
        graphEdges: graphSnapshot.edgeCount,
        blockedEdges: graphSnapshot.blockedEdgeCount,
      },
      areaHealthPct,
      nodes: nodesWithTelemetry,
      edges: graphSnapshot.edges,
      hotspots,
      responders,
      stack: this.undoStack.getSnapshot(),
      queue: this.reportQueue.getSnapshot(),
      linkedList: this.patrolList.getSnapshot(),
      tree: this.regionTree.toJSON(summaries),
      graph: graphSnapshot,
    };
  }
}

export const dsManager = new DataStructureManager();
