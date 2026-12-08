/**
 * Singleton DataStructureManager with Write-Through (DB-First) synchronization
 * between Prisma SQLite and all 6 in-memory pure data structures.
 *
 * Architecture guarantee:
 *  - Backend runs single-instance (PM2 fork mode, instances: 1).
 *  - Every state mutation succeeds inside a Prisma SQLite transaction FIRST
 *    before mutating any in-memory structure.
 *  - On server startup, `hydrateDataStructures()` rebuilds all in-memory
 *    structures deterministically from SQLite, including replaying UNDO/REDO
 *    logs with full 4-sensor and severity snapshots.
 */

import { prisma } from './prisma.js';
import { ActivityUndoStack, ActivitySnapshot } from '../data-structures/Stack.js';
import { ReportQueue, QueuedReport } from '../data-structures/Queue.js';
import { CircularHotspotLinkedList, ActiveHotspotNodeData } from '../data-structures/LinkedList.js';
import { RegionTree, RegionTreeNode, RegionLevel, NodeHotspotSummary } from '../data-structures/RegionTree.js';
import { RouteGraph } from '../data-structures/RouteGraph.js';

export type HotspotStatus = 'menunggu' | 'aktif' | 'dipadamkan' | 'padam';
export type HotspotSeverity = 'rendah' | 'sedang' | 'tinggi';

const DEFAULT_TELEMETRY = {
  tempC: 24.5,
  smokePpm: 35,
  humidityPct: 68,
  soilMoisturePct: 64,
};

const STATUS_PRIORITY: Record<string, number> = {
  aktif: 3,
  dipadamkan: 2,
  menunggu: 1,
};

const SEVERITY_PRIORITY: Record<string, number> = {
  tinggi: 3,
  sedang: 2,
  rendah: 1,
};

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

  /** Separated GIS polyline layer mapped by canonical undirected edge key (`u::v`). */
  private edgeGeometries = new Map<
    string,
    { fromNodeId: string; toNodeId: string; coords: [number, number][] }
  >();

  private isHydrated = false;

  private makeEdgeKey(u: string, v: string): string {
    return u < v ? `${u}::${v}` : `${v}::${u}`;
  }

  /** Parse stored JSON polyline safely, returning null if malformed. */
  private parseGeometryJson(raw: string | null | undefined): [number, number][] | null {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.length >= 2 &&
        parsed.every(
          (pt) =>
            Array.isArray(pt) &&
            pt.length === 2 &&
            typeof pt[0] === 'number' &&
            typeof pt[1] === 'number',
        )
      ) {
        return parsed as [number, number][];
      }
    } catch {
      // Fallback to straight line between endpoints if JSON is invalid
    }
    return null;
  }

  /** Retrieve oriented polyline coordinates from `fromNodeId` to `toNodeId`. */
  public getEdgeGeometry(fromNodeId: string, toNodeId: string): [number, number][] {
    const key = this.makeEdgeKey(fromNodeId, toNodeId);
    const stored = this.edgeGeometries.get(key);
    if (stored && stored.coords.length >= 2) {
      if (stored.fromNodeId === fromNodeId && stored.toNodeId === toNodeId) {
        return stored.coords.map((pt) => [pt[0], pt[1]] as [number, number]);
      }
      return [...stored.coords].reverse().map((pt) => [pt[0], pt[1]] as [number, number]);
    }
    const u = this.routeGraph.getVertex(fromNodeId);
    const v = this.routeGraph.getVertex(toNodeId);
    if (u && v) {
      return [
        [u.latitude, u.longitude],
        [v.latitude, v.longitude],
      ];
    }
    return [];
  }

  /** Stitch consecutive edge polylines along a logical RouteGraph node path. */
  public buildRouteGeometry(path: string[]): [number, number][] {
    if (path.length < 2) return [];
    const stitched: [number, number][] = [];
    for (let i = 0; i < path.length - 1; i += 1) {
      const segment = this.getEdgeGeometry(path[i], path[i + 1]);
      if (segment.length === 0) continue;
      if (stitched.length > 0) {
        stitched.push(...segment.slice(1));
      } else {
        stitched.push(...segment);
      }
    }
    return stitched;
  }

  /** Return pure RouteGraph snapshot enriched with separated GIS edge polylines. */
  public getGraphSnapshotWithGeometry() {
    const snap = this.routeGraph.getSnapshot();
    return {
      ...snap,
      edges: snap.edges.map((edge) => ({
        ...edge,
        geometry: this.getEdgeGeometry(edge.fromNodeId, edge.toNodeId),
      })),
    };
  }

  /** Run RouteGraph algorithm comparison and attach stitched trail polylines for map rendering. */
  public optimizeRouteWithGeometry(start: string, end: string) {
    const comparison = this.routeGraph.compareAlgorithms(start, end);
    return {
      ...comparison,
      dijkstra: {
        ...comparison.dijkstra,
        routeGeometry: comparison.dijkstra.found ? this.buildRouteGeometry(comparison.dijkstra.path) : [],
      },
      bfs: {
        ...comparison.bfs,
        routeGeometry: comparison.bfs.found ? this.buildRouteGeometry(comparison.bfs.path) : [],
      },
      dfs: {
        ...comparison.dfs,
        routeGeometry: comparison.dfs.found ? this.buildRouteGeometry(comparison.dfs.path) : [],
      },
    };
  }

  /**
   * Select the nearest available TRC responder to a target node via RouteGraph.dijkstra.
   * Excludes busy responders, compares shortest physical distance (tie-breaker: fewest hops),
   * and returns stitched OSM route geometry along with per-post distance comparison.
   */
  public async findNearestResponderRoute(targetNodeId: string, busyResponderIds: string[] = []) {
    const blockedEdgeCount = this.routeGraph.getEdges().filter((e) => e.isBlocked).length;
    const targetVertex = this.routeGraph.getVertex(targetNodeId);

    if (!targetVertex) {
      return {
        found: false,
        reason: 'target_not_found' as const,
        targetNodeId,
        selectedResponder: null,
        route: null,
        candidates: [],
        blockedEdgeCount,
        message: `Titik target ${targetNodeId} tidak ditemukan pada graf kawasan.`,
      };
    }

    const busySet = new Set(busyResponderIds.filter(Boolean));
    const allResponders = await prisma.user.findMany({
      where: { role: 'responder' },
      orderBy: { id: 'asc' },
      select: { id: true, name: true, email: true, assignedPostId: true },
    });

    const availableResponders = allResponders.filter((r) => !busySet.has(r.id));

    if (availableResponders.length === 0) {
      return {
        found: false,
        reason: 'all_busy' as const,
        targetNodeId,
        selectedResponder: null,
        route: null,
        candidates: [],
        blockedEdgeCount,
        message: 'Seluruh regu TRC sedang bertugas. Tunggu hingga ada regu yang kembali Siaga.',
      };
    }

    const responderById = new Map(availableResponders.map((r) => [r.id, r]));
    const nearest = this.routeGraph.findNearestOrigin(
      availableResponders.map((r) => ({
        id: r.id,
        originNodeId: r.assignedPostId ?? 'TRT-00',
      })),
      targetNodeId,
    );

    const candidates = nearest.evaluations.map((entry) => {
      const responder = responderById.get(entry.id)!;
      return {
        responderId: responder.id,
        responderName: responder.name,
        assignedPostId: entry.originNodeId,
        found: entry.result.found,
        totalDistanceKm: entry.result.totalDistanceKm,
        hopCount: entry.result.hopCount,
        visitedCount: entry.result.visitedCount,
        stepCount: entry.result.stepCount,
        executionTimeMs: entry.result.executionTimeMs,
        message: entry.result.message,
      };
    });

    if (!nearest.found || !nearest.selected) {
      return {
        found: false,
        reason: 'all_blocked' as const,
        targetNodeId,
        selectedResponder: null,
        route: null,
        candidates,
        blockedEdgeCount,
        message: `Seluruh jalur dari posko regu siaga menuju ${targetVertex.code} (${targetVertex.name}) sedang terblokir.`,
      };
    }

    const bestResponder = responderById.get(nearest.selected.id)!;
    const bestRoute = nearest.selected.result;
    const stitched = this.buildRouteGeometry(bestRoute.path);
    const routeGeometry: [number, number][] =
      stitched.length >= 2
        ? stitched
        : bestRoute.pathDetails.map((p) => [p.latitude, p.longitude] as [number, number]);

    return {
      found: true,
      reason: null,
      targetNodeId,
      selectedResponder: {
        id: bestResponder.id,
        name: bestResponder.name,
        email: bestResponder.email,
        assignedPostId: nearest.selected.originNodeId,
      },
      route: {
        ...bestRoute,
        routeGeometry,
      },
      candidates,
      blockedEdgeCount,
    };
  }

  /** Deterministically rebuild all in-memory data structures from SQLite. */
  public async hydrateDataStructures(): Promise<void> {
    this.undoStack.clear();
    this.reportQueue.clear(true);
    this.patrolList.clear();
    this.routeGraph.clear();
    this.edgeGeometries.clear();
    this.regionTree.root = null;
    this.latestTelemetry.clear();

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

    // 3. Hydrate RouteGraph edges (pure logical graph) and separated GIS polyline cache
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
      const parsedCoords = this.parseGeometryJson(edge.geometryJson);
      if (parsedCoords) {
        this.edgeGeometries.set(this.makeEdgeKey(edge.fromNodeId, edge.toNodeId), {
          fromNodeId: edge.fromNodeId,
          toNodeId: edge.toNodeId,
          coords: parsedCoords,
        });
      }
    }

    // 4. Hydrate ReportQueue (hotspots with status = 'menunggu', ordered createdAt ASC)
    const waitingHotspots = await prisma.hotspot.findMany({
      where: { status: 'menunggu' },
      orderBy: { createdAt: 'asc' },
      include: { node: true, reporter: true },
    });
    for (const h of waitingHotspots) {
      this.reportQueue.enqueue(this.toQueuedReport(h), true);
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

    // 6. Hydrate ActivityUndoStack by replaying activity_logs chronologically (last 100 entries)
    //    UNDO_ACTION pops and REDO_ACTION re-applies so undone actions never ghost-reappear on restart.
    const logs = await prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        actor: true,
        hotspot: { include: { node: true } },
      },
    });
    logs.reverse();
    for (const log of logs) {
      if (log.actionType === 'UNDO_ACTION') {
        this.undoStack.pop();
        continue;
      }
      if (log.actionType === 'REDO_ACTION') {
        this.undoStack.redo();
        continue;
      }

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
          prevSeverity: log.prevSeverity ?? undefined,
          newSeverity: log.newSeverity ?? undefined,
          prevTempC: log.prevTempC ?? undefined,
          newTempC: log.newTempC ?? undefined,
          prevSmokePpm: log.prevSmokePpm ?? undefined,
          newSmokePpm: log.newSmokePpm ?? undefined,
          prevHumidityPct: log.prevHumidityPct ?? undefined,
          newHumidityPct: log.newHumidityPct ?? undefined,
          prevSoilMoisturePct: log.prevSoilMoisturePct ?? undefined,
          newSoilMoisturePct: log.newSoilMoisturePct ?? undefined,
          timestamp: log.createdAt.toISOString(),
        },
        true,
      );
    }
    // Redo stack initializes empty on fresh server boot
    this.undoStack.clearRedo();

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

  private toQueuedReport(h: {
    id: string;
    nodeId: string;
    reporterId: string;
    severity: string;
    tempC: number;
    smokePpm: number;
    humidityPct: number;
    soilMoisturePct: number;
    description: string;
    createdAt: Date;
    node: { code: string; name: string };
    reporter: { name: string };
  }): QueuedReport {
    return {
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
    };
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
        maxTempC: DEFAULT_TELEMETRY.tempC,
        maxSmokePpm: DEFAULT_TELEMETRY.smokePpm,
      });
    }

    for (const h of hotspots) {
      const entry = map.get(h.nodeId);
      if (!entry) continue;
      if (h.status === 'aktif') entry.activeCount += 1;
      if (h.status === 'menunggu') entry.waitingCount += 1;
      if (h.status === 'dipadamkan') entry.extinguishingCount += 1;
      if (h.tempC > entry.maxTempC) entry.maxTempC = h.tempC;
      if (h.smokePpm > entry.maxSmokePpm) entry.maxSmokePpm = h.smokePpm;

      const currentRank = entry.maxSeverity ? SEVERITY_PRIORITY[entry.maxSeverity] : 0;
      const candidateRank = SEVERITY_PRIORITY[h.severity] ?? 0;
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

    const metrics = this.reportQueue.enqueue(this.toQueuedReport(created));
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
          prevSeverity: front.severity,
          newSeverity: updatedHotspot.severity,
          prevTempC: front.tempC,
          newTempC: updatedHotspot.tempC,
          prevSmokePpm: front.smokePpm,
          newSmokePpm: updatedHotspot.smokePpm,
          prevHumidityPct: front.humidityPct,
          newHumidityPct: updatedHotspot.humidityPct,
          prevSoilMoisturePct: front.soilMoisturePct,
          newSoilMoisturePct: updatedHotspot.soilMoisturePct,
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
      prevSeverity: front.severity,
      newSeverity: updated.severity,
      prevTempC: front.tempC,
      newTempC: updated.tempC,
      prevSmokePpm: front.smokePpm,
      newSmokePpm: updated.smokePpm,
      prevHumidityPct: front.humidityPct,
      newHumidityPct: updated.humidityPct,
      prevSoilMoisturePct: front.soilMoisturePct,
      newSoilMoisturePct: updated.soilMoisturePct,
      timestamp: log.createdAt.toISOString(),
    });

    return { item: dequeued.item, hotspot: updated, metrics: dequeued.metrics };
  }

  /** Write-Through: Update hotspot status (and optionally assign responder, description, or telemetry). */
  public async updateHotspotStatus(params: {
    hotspotId: string;
    actorId: string;
    actorName: string;
    newStatus: HotspotStatus;
    assignedResponderId?: string | null;
    severity?: HotspotSeverity;
    description?: string;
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

    const nextTempC = params.tempC ?? (params.newStatus === 'padam' ? 25.0 : existing.tempC);
    const nextSmokePpm = params.smokePpm ?? (params.newStatus === 'padam' ? 40 : existing.smokePpm);
    const nextHumidityPct = params.humidityPct ?? (params.newStatus === 'padam' ? 68 : existing.humidityPct);
    const nextSoilMoisturePct =
      params.soilMoisturePct ?? (params.newStatus === 'padam' ? 70 : existing.soilMoisturePct);
    const nextSeverity = params.severity ?? existing.severity;

    const { updated, log } = await prisma.$transaction(async (tx) => {
      const nextHotspot = await tx.hotspot.update({
        where: { id: params.hotspotId },
        data: {
          status: params.newStatus,
          assignedResponderId:
            params.assignedResponderId !== undefined
              ? params.assignedResponderId
              : existing.assignedResponderId,
          severity: nextSeverity,
          description: params.description !== undefined ? params.description.trim() : existing.description,
          tempC: nextTempC,
          smokePpm: nextSmokePpm,
          humidityPct: nextHumidityPct,
          soilMoisturePct: nextSoilMoisturePct,
          resolvedAt: params.newStatus === 'padam' ? new Date() : null,
        },
        include: { node: true, reporter: true, assignedResponder: true },
      });

      const createdLog = await tx.activityLog.create({
        data: {
          hotspotId: existing.id,
          actorId: params.actorId,
          actionType: params.actionType ?? 'STATUS_CHANGE',
          prevStatus: existing.status,
          newStatus: params.newStatus,
          prevSeverity: existing.severity,
          newSeverity: nextHotspot.severity,
          prevTempC: existing.tempC,
          newTempC: nextHotspot.tempC,
          prevSmokePpm: existing.smokePpm,
          newSmokePpm: nextHotspot.smokePpm,
          prevHumidityPct: existing.humidityPct,
          newHumidityPct: nextHotspot.humidityPct,
          prevSoilMoisturePct: existing.soilMoisturePct,
          newSoilMoisturePct: nextHotspot.soilMoisturePct,
        },
      });

      return { updated: nextHotspot, log: createdLog };
    });

    this.latestTelemetry.set(updated.nodeId, {
      tempC: updated.tempC,
      smokePpm: updated.smokePpm,
      humidityPct: updated.humidityPct,
      soilMoisturePct: updated.soilMoisturePct,
    });

    // Sync in-memory structures after DB commit
    if (existing.status === 'menunggu' && params.newStatus !== 'menunggu') {
      this.reportQueue.removeById(existing.id, false);
    } else if (existing.status !== 'menunggu' && params.newStatus === 'menunggu') {
      this.reportQueue.removeById(existing.id, false);
      this.reportQueue.enqueue(this.toQueuedReport(updated));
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
      prevTempC: existing.tempC,
      newTempC: updated.tempC,
      prevSmokePpm: existing.smokePpm,
      newSmokePpm: updated.smokePpm,
      prevHumidityPct: existing.humidityPct,
      newHumidityPct: updated.humidityPct,
      prevSoilMoisturePct: existing.soilMoisturePct,
      newSoilMoisturePct: updated.soilMoisturePct,
      timestamp: log.createdAt.toISOString(),
    });

    return { hotspot: updated, stackMetrics };
  }

  /** Write-Through: Cancel a waiting report in DB and remove from ReportQueue. */
  public async cancelWaitingReport(hotspotId: string) {
    const existing = await prisma.hotspot.findUnique({ where: { id: hotspotId } });
    if (!existing) throw new Error('Laporan tidak ditemukan.');

    await prisma.$transaction(async (tx) => {
      await tx.activityLog.deleteMany({ where: { hotspotId } });
      await tx.hotspot.delete({ where: { id: hotspotId } });
    });

    const removed = this.reportQueue.removeById(hotspotId, true);
    this.patrolList.delete(hotspotId);
    return removed;
  }

  /** Write-Through: Update waiting report severity or description while preserving FIFO position. */
  public async updateWaitingReport(params: {
    hotspotId: string;
    requesterId: string;
    requesterRole: string;
    severity?: HotspotSeverity;
    description?: string;
  }) {
    const existing = await prisma.hotspot.findUnique({
      where: { id: params.hotspotId },
      include: { node: true, reporter: true },
    });
    if (!existing) throw new Error('Laporan tidak ditemukan.');
    if (existing.status !== 'menunggu') {
      throw new Error('Hanya laporan berstatus menunggu verifikasi yang dapat disunting.');
    }
    if (params.requesterRole !== 'admin' && existing.reporterId !== params.requesterId) {
      throw new Error('Anda tidak memiliki izin menyunting laporan ini.');
    }

    const nextSeverity = params.severity ?? (existing.severity as HotspotSeverity);
    const nextDescription = params.description !== undefined ? params.description.trim() : existing.description;
    if (!nextDescription) {
      throw new Error('Deskripsi laporan tidak boleh kosong.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      return tx.hotspot.update({
        where: { id: params.hotspotId },
        data: {
          severity: nextSeverity,
          description: nextDescription,
        },
        include: { node: true, reporter: true },
      });
    });

    const queueRes = this.reportQueue.updateById(updated.id, {
      severity: nextSeverity,
      description: nextDescription,
    });

    return { hotspot: updated, queueMetrics: queueRes.metrics };
  }

  /** Write-Through: Delete an incident/hotspot record and remove from Queue & Circular Linked List. */
  public async deleteHotspot(hotspotId: string) {
    const existing = await prisma.hotspot.findUnique({ where: { id: hotspotId } });
    if (!existing) throw new Error('Data insiden tidak ditemukan.');

    await prisma.$transaction(async (tx) => {
      await tx.activityLog.deleteMany({ where: { hotspotId } });
      await tx.hotspot.delete({ where: { id: hotspotId } });
    });

    this.reportQueue.removeById(hotspotId, true);
    const listRemoved = this.patrolList.delete(hotspotId);
    return { deletedId: hotspotId, listMetrics: listRemoved.metrics };
  }

  /** Write-Through: Undo latest action on Stack (DB-first revert status, severity, & 4 sensors). */
  public async undoLastAction(actorId: string) {
    const top: ActivitySnapshot | null = this.undoStack.peek();
    if (!top) {
      return { action: null, metrics: { stepCount: 1, executionTimeMs: 0 } };
    }

    const revertStatus = (top.prevStatus ?? 'menunggu') as HotspotStatus;

    const updated = await prisma.$transaction(async (tx) => {
      const exists = await tx.hotspot.findUnique({ where: { id: top.hotspotId } });
      if (!exists) return null;

      const revertSeverity = top.prevSeverity ?? exists.severity;
      const revertTempC = top.prevTempC ?? exists.tempC;
      const revertSmokePpm = top.prevSmokePpm ?? exists.smokePpm;
      const revertHumidityPct = top.prevHumidityPct ?? exists.humidityPct;
      const revertSoilMoisturePct = top.prevSoilMoisturePct ?? exists.soilMoisturePct;

      const reverted = await tx.hotspot.update({
        where: { id: top.hotspotId },
        data: {
          status: revertStatus,
          severity: revertSeverity,
          tempC: revertTempC,
          smokePpm: revertSmokePpm,
          humidityPct: revertHumidityPct,
          soilMoisturePct: revertSoilMoisturePct,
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
          prevSeverity: top.newSeverity ?? exists.severity,
          newSeverity: revertSeverity,
          prevTempC: top.newTempC ?? exists.tempC,
          newTempC: revertTempC,
          prevSmokePpm: top.newSmokePpm ?? exists.smokePpm,
          newSmokePpm: revertSmokePpm,
          prevHumidityPct: top.newHumidityPct ?? exists.humidityPct,
          newHumidityPct: revertHumidityPct,
          prevSoilMoisturePct: top.newSoilMoisturePct ?? exists.soilMoisturePct,
          newSoilMoisturePct: revertSoilMoisturePct,
        },
      });

      return reverted;
    });

    const popped = this.undoStack.pop();

    if (updated) {
      this.latestTelemetry.set(updated.nodeId, {
        tempC: updated.tempC,
        smokePpm: updated.smokePpm,
        humidityPct: updated.humidityPct,
        soilMoisturePct: updated.soilMoisturePct,
      });

      if (revertStatus === 'menunggu') {
        this.patrolList.delete(updated.id);
        this.reportQueue.removeById(updated.id, false);
        this.reportQueue.enqueue(this.toQueuedReport(updated));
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

  /** Write-Through: Redo most recently undone action (DB-first re-apply status, severity, & 4 sensors). */
  public async redoLastAction(actorId: string) {
    const redoTop = this.undoStack.peekRedo();
    if (!redoTop) {
      return { action: null, metrics: { stepCount: 1, executionTimeMs: 0 } };
    }

    const reapplyStatus = redoTop.newStatus as HotspotStatus;

    const updated = await prisma.$transaction(async (tx) => {
      const exists = await tx.hotspot.findUnique({ where: { id: redoTop.hotspotId } });
      if (!exists) return null;

      const reapplySeverity = redoTop.newSeverity ?? exists.severity;
      const reapplyTempC = redoTop.newTempC ?? exists.tempC;
      const reapplySmokePpm = redoTop.newSmokePpm ?? exists.smokePpm;
      const reapplyHumidityPct = redoTop.newHumidityPct ?? exists.humidityPct;
      const reapplySoilMoisturePct = redoTop.newSoilMoisturePct ?? exists.soilMoisturePct;

      const reapplied = await tx.hotspot.update({
        where: { id: redoTop.hotspotId },
        data: {
          status: reapplyStatus,
          severity: reapplySeverity,
          tempC: reapplyTempC,
          smokePpm: reapplySmokePpm,
          humidityPct: reapplyHumidityPct,
          soilMoisturePct: reapplySoilMoisturePct,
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
          prevSeverity: redoTop.prevSeverity ?? exists.severity,
          newSeverity: reapplySeverity,
          prevTempC: redoTop.prevTempC ?? exists.tempC,
          newTempC: reapplyTempC,
          prevSmokePpm: redoTop.prevSmokePpm ?? exists.smokePpm,
          newSmokePpm: reapplySmokePpm,
          prevHumidityPct: redoTop.prevHumidityPct ?? exists.humidityPct,
          newHumidityPct: reapplyHumidityPct,
          prevSoilMoisturePct: redoTop.prevSoilMoisturePct ?? exists.soilMoisturePct,
          newSoilMoisturePct: reapplySoilMoisturePct,
        },
      });

      return reapplied;
    });

    const redone = this.undoStack.redo();

    if (updated) {
      this.latestTelemetry.set(updated.nodeId, {
        tempC: updated.tempC,
        smokePpm: updated.smokePpm,
        humidityPct: updated.humidityPct,
        soilMoisturePct: updated.soilMoisturePct,
      });

      if (reapplyStatus === 'aktif' || reapplyStatus === 'dipadamkan') {
        this.reportQueue.removeById(updated.id, false);
        this.patrolList.insert(this.toActiveNodeData(updated));
      } else if (reapplyStatus === 'menunggu') {
        this.patrolList.delete(updated.id);
        this.reportQueue.removeById(updated.id, false);
        this.reportQueue.enqueue(this.toQueuedReport(updated));
      } else {
        this.patrolList.delete(updated.id);
        this.reportQueue.removeById(updated.id, false);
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
    const prevReading = this.latestTelemetry.get(params.nodeId) ?? DEFAULT_TELEMETRY;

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
          prevSeverity: 'rendah',
          newSeverity: severity,
          prevTempC: prevReading.tempC,
          newTempC: h.tempC,
          prevSmokePpm: prevReading.smokePpm,
          newSmokePpm: h.smokePpm,
          prevHumidityPct: prevReading.humidityPct,
          newHumidityPct: h.humidityPct,
          prevSoilMoisturePct: prevReading.soilMoisturePct,
          newSoilMoisturePct: h.soilMoisturePct,
        },
      });
      return { created: h, log: l };
    });

    if (targetStatus === 'menunggu') {
      this.reportQueue.enqueue(this.toQueuedReport(created));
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
      prevSeverity: 'rendah',
      newSeverity: severity,
      prevTempC: prevReading.tempC,
      newTempC: created.tempC,
      prevSmokePpm: prevReading.smokePpm,
      newSmokePpm: created.smokePpm,
      prevHumidityPct: prevReading.humidityPct,
      newHumidityPct: created.humidityPct,
      prevSoilMoisturePct: prevReading.soilMoisturePct,
      newSoilMoisturePct: created.soilMoisturePct,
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

    const graphSnapshot = this.getGraphSnapshotWithGeometry();
    const nodesWithTelemetry = graphSnapshot.vertices.map((v) => {
      const s = summaries.get(v.id);
      const nodeActiveCandidates = hotspots.filter(
        (h) => h.nodeId === v.id && (h.status === 'aktif' || h.status === 'dipadamkan' || h.status === 'menunggu'),
      );
      nodeActiveCandidates.sort((a, b) => {
        const statusDiff = (STATUS_PRIORITY[b.status] ?? 0) - (STATUS_PRIORITY[a.status] ?? 0);
        if (statusDiff !== 0) return statusDiff;
        const sevDiff = (SEVERITY_PRIORITY[b.severity] ?? 0) - (SEVERITY_PRIORITY[a.severity] ?? 0);
        if (sevDiff !== 0) return sevDiff;
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      });
      const activeHotspot = nodeActiveCandidates[0];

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
        tempC: activeHotspot?.tempC ?? latest?.tempC ?? s?.maxTempC ?? DEFAULT_TELEMETRY.tempC,
        smokePpm: activeHotspot?.smokePpm ?? latest?.smokePpm ?? s?.maxSmokePpm ?? DEFAULT_TELEMETRY.smokePpm,
        humidityPct: activeHotspot?.humidityPct ?? latest?.humidityPct ?? DEFAULT_TELEMETRY.humidityPct,
        soilMoisturePct: activeHotspot?.soilMoisturePct ?? latest?.soilMoisturePct ?? DEFAULT_TELEMETRY.soilMoisturePct,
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
