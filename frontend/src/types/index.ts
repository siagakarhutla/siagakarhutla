export type UserRole = 'admin' | 'responder' | 'reporter';
export type HotspotStatus = 'menunggu' | 'aktif' | 'dipadamkan' | 'padam';
export type HotspotSeverity = 'rendah' | 'sedang' | 'tinggi';
export type NodeVisualStatus = 'kebakaran' | 'asap_tinggi' | 'siaga' | 'ditangani' | 'aman';

export interface AuthUser {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  assignedPostId: string | null;
}

export interface GraphVertex {
  id: string;
  code: string;
  name: string;
  type: 'posko' | 'persimpangan' | 'titik_pantau';
  regionId: string;
  latitude: number;
  longitude: number;
}

export interface MonitorNode extends GraphVertex {
  visualStatus: NodeVisualStatus;
  tempC: number;
  smokePpm: number;
  humidityPct: number;
  soilMoisturePct: number;
  activeHotspotId: string | null;
  activeHotspotStatus: HotspotStatus | null;
  severity: HotspotSeverity | null;
  assignedResponderId: string | null;
  assignedResponderName: string | null;
}

export interface GraphEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  distanceKm: number;
  roadCondition: string;
  isBlocked: boolean;
  geometry?: [number, number][];
}

export interface HotspotRecord {
  id: string;
  nodeId: string;
  reporterId: string;
  assignedResponderId: string | null;
  severity: HotspotSeverity;
  status: HotspotStatus;
  tempC: number;
  smokePpm: number;
  humidityPct: number;
  soilMoisturePct: number;
  description: string;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  node: {
    id: string;
    code: string;
    name: string;
    type: string;
    latitude: number;
    longitude: number;
    region?: { id: string; name: string; level: string };
  };
  reporter?: { id: string; name: string; email?: string };
  assignedResponder?: { id: string; name: string; email?: string; assignedPostId?: string | null } | null;
}

export interface ResponderUser {
  id: string;
  name: string;
  email: string;
  assignedPostId: string | null;
}

export interface ActivitySnapshotItem {
  id: string;
  hotspotId: string;
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  actorId: string;
  actorName: string;
  actionType: string;
  prevStatus: string | null;
  newStatus: string;
  prevSeverity?: string;
  newSeverity?: string;
  prevTempC?: number;
  newTempC?: number;
  prevSmokePpm?: number;
  newSmokePpm?: number;
  prevHumidityPct?: number;
  newHumidityPct?: number;
  prevSoilMoisturePct?: number;
  newSoilMoisturePct?: number;
  timestamp: string;
}

export interface QueuedReportItem {
  id: string;
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  reporterId: string;
  reporterName: string;
  severity: HotspotSeverity;
  tempC: number;
  smokePpm: number;
  humidityPct: number;
  soilMoisturePct: number;
  description: string;
  createdAt: string;
}

export interface QueueLogEntry {
  id: string;
  timestamp: string;
  operation: 'ENQUEUE' | 'DEQUEUE' | 'CANCEL' | 'HYDRATE' | 'CLEAR';
  reportId: string;
  detail: string;
  executionTimeMs: number;
}

export interface PatrolNodeItem {
  id: string;
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  regionId: string;
  latitude: number;
  longitude: number;
  severity: HotspotSeverity;
  status: 'aktif' | 'dipadamkan';
  tempC: number;
  smokePpm: number;
  humidityPct: number;
  soilMoisturePct: number;
  assignedResponderId: string | null;
  assignedResponderName: string | null;
  lastCheckedAt: string;
  isCurrentPatrol: boolean;
  isHead: boolean;
  isTail: boolean;
}

export interface RegionTreeJsonNode {
  id: string;
  name: string;
  level: string;
  activeHotspots: number;
  waitingHotspots: number;
  monitorNodes: Array<{
    id: string;
    code: string;
    name: string;
    type: string;
    activeCount: number;
    waitingCount: number;
    maxSeverity: HotspotSeverity | null;
    maxTempC: number;
    maxSmokePpm: number;
  }>;
  children: RegionTreeJsonNode[];
}

export interface RouteAlgorithmResult {
  algorithm: 'dijkstra' | 'bfs' | 'dfs';
  found: boolean;
  startId: string;
  endId: string;
  path: string[];
  pathDetails: Array<{ id: string; code: string; name: string; latitude: number; longitude: number }>;
  routeGeometry?: [number, number][];
  totalDistanceKm: number;
  hopCount: number;
  visitedCount: number;
  stepCount: number;
  executionTimeMs: number;
  message?: string;
}

export interface RouteComparisonResponse {
  start: string;
  end: string;
  dijkstra: RouteAlgorithmResult;
  bfs: RouteAlgorithmResult;
  dfs: RouteAlgorithmResult;
  alternatives: {
    count: number;
    capped: boolean;
    samplePaths: string[][];
    stepCount: number;
    executionTimeMs: number;
  };
  blockedEdgeCount: number;
}

export interface NearestResponderCandidate {
  responderId: string;
  responderName: string;
  assignedPostId: string;
  found: boolean;
  totalDistanceKm: number;
  hopCount: number;
  visitedCount: number;
  stepCount: number;
  executionTimeMs: number;
  message?: string;
}

export interface NearestResponderResponse {
  found: boolean;
  reason: 'target_not_found' | 'all_busy' | 'all_blocked' | null;
  targetNodeId: string;
  selectedResponder: ResponderUser | null;
  route: RouteAlgorithmResult | null;
  candidates: NearestResponderCandidate[];
  blockedEdgeCount: number;
  message?: string;
}

export type DispatchStage = 'Menuju Lokasi' | 'Memadamkan' | 'Kembali ke Posko';

export interface DispatchPathCheckpoint {
  nodeId: string;
  nodeCode: string;
  progressPct: number;
}

export interface ActiveDispatch {
  id: string;
  responderId: string;
  responderName: string;
  originPostId: string;
  color: string;
  targetNodeId: string;
  targetCode: string;
  targetName: string;
  targetHotspotId: string | null;
  totalDistanceKm: number;
  hopCount: number;
  path: string[];
  routeCoords: [number, number][];
  stage: DispatchStage;
  progress: number;
  travelProgress: number;
  extinguishingNodeId: string | null;
  extinguishingNodeCode: string | null;
  extinguishingHotspotId: string | null;
  extinguishedNodeIds: string[];
  pathCheckpoints: DispatchPathCheckpoint[];
}

export interface DispatchNotice {
  type: 'info' | 'success' | 'error';
  message: string;
}

export type TickVisualStatus = 'kebakaran' | 'asap_tinggi' | 'siaga' | 'aman';

export interface SimulationTickResponse {
  targetNode: GraphVertex;
  tempC: number;
  smokePpm: number;
  humidityPct: number;
  soilMoisturePct: number;
  visualStatus: TickVisualStatus;
  statusLabel: string;
  transition: 'anomaly' | 'recovery';
}

export interface SimulationToast {
  id: number;
  nodeCode: string;
  nodeName: string;
  tempC: number;
  smokePpm: number;
  visualStatus: TickVisualStatus;
  statusLabel: string;
  transition: 'anomaly' | 'recovery';
}

export interface FullSystemSnapshot {
  summaryPills: {
    stackSize: number;
    stackRedoSize: number;
    queueSize: number;
    linkedListSize: number;
    treeLevels: number;
    treeLeaves: number;
    graphVertices: number;
    graphEdges: number;
    blockedEdges: number;
  };
  areaHealthPct: number;
  nodes: MonitorNode[];
  edges: GraphEdge[];
  hotspots: HotspotRecord[];
  responders: ResponderUser[];
  stack: {
    size: number;
    redoSize: number;
    top: ActivitySnapshotItem | null;
    redoTop: ActivitySnapshotItem | null;
    items: ActivitySnapshotItem[];
    redoItems: ActivitySnapshotItem[];
  };
  queue: {
    front: QueuedReportItem | null;
    items: QueuedReportItem[];
    metrics: {
      currentLength: number;
      totalEnqueued: number;
      totalDequeued: number;
      totalCancelled: number;
    };
    logs: QueueLogEntry[];
  };
  linkedList: {
    size: number;
    headId: string | null;
    tailId: string | null;
    currentPatrol: PatrolNodeItem | null;
    nodes: PatrolNodeItem[];
  };
  tree: {
    root: RegionTreeJsonNode | null;
    leafCount: number;
  };
  graph: {
    vertexCount: number;
    edgeCount: number;
    blockedEdgeCount: number;
    vertices: GraphVertex[];
    edges: GraphEdge[];
    adjacencyList: Record<
      string,
      Array<{ edgeId: string; to: string; weightKm: number; roadCondition: string; isBlocked: boolean }>
    >;
  };
}
