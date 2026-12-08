/**
 * Reproducible Quantitative Experiment Runner for SiagaKarhutla Research Article (TEKNOSI).
 *
 * Generates empirical CSV and JSON datasets in `docs/experiments/`:
 *  1. `adt-baseline-comparison.csv`: Pure ADT vs. naive baselines (30 reps, N = 50, 200, 1000)
 *     with mean, median, standard deviation (SD), p95, and speedup ratio.
 *  2. `adt-profile-summary.csv`: Runtime profile across all 6 pure ADTs (30 reps, N = 50, 200, 1000).
 *  3. `tahura-blockade-resilience.csv`: Systematic 0-to-3 edge blockade resilience analysis
 *     on the real 30-node / 31-edge Tahura Raden Soerjo OSM trail topology.
 *  4. `tahura-critical-edges.csv`: Exhaustive single-edge failure impact & cut-edge identification.
 *  5. `paper-experiments-summary.json`: Consolidated machine-readable experiment output.
 *
 * Usage:
 *   cd backend && npx tsx scripts/run-paper-experiments.ts
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ActivityUndoStack } from '../src/data-structures/Stack.js';
import { ReportQueue } from '../src/data-structures/Queue.js';
import { CircularHotspotLinkedList } from '../src/data-structures/LinkedList.js';
import { NodeHotspotSummary, RegionTree, RegionTreeNode } from '../src/data-structures/RegionTree.js';
import { RouteGraph } from '../src/data-structures/RouteGraph.js';

interface TrailNode {
  id: string;
  code: string;
  name: string;
  type: 'posko' | 'persimpangan' | 'titik_pantau';
  regionId: string;
  latitude: number;
  longitude: number;
}

interface TrailEdge {
  fromNodeId: string;
  toNodeId: string;
  distanceKm: number;
  roadCondition: string;
}

interface TrailDataset {
  source: string;
  nodeCount: number;
  edgeCount: number;
  nodes: TrailNode[];
  edges: TrailEdge[];
}

interface SummaryStats {
  meanMs: number;
  medianMs: number;
  sdMs: number;
  p95Ms: number;
}

interface BaselineComparisonRow {
  experiment: string;
  datasetSize: number;
  repetitions: number;
  pureAdtLabel: string;
  pureAdtBigO: string;
  pureMeanMs: number;
  pureMedianMs: number;
  pureSdMs: number;
  pureP95Ms: number;
  baselineLabel: string;
  baselineBigO: string;
  baselineMeanMs: number;
  baselineMedianMs: number;
  baselineSdMs: number;
  baselineP95Ms: number;
  speedupRatio: number;
}

interface AdtProfileRow {
  structure: string;
  operation: string;
  bigO: string;
  datasetSize: number;
  repetitions: number;
  meanMs: number;
  medianMs: number;
  sdMs: number;
  p95Ms: number;
}

interface BlockadeResilienceRow {
  blockedEdgeCount: number;
  mode: string;
  trials: number;
  totalTargetEvaluations: number;
  reachableCount: number;
  unreachableCount: number;
  reachabilityRatePct: number;
  reassignedPostCount: number;
  reassignmentRatePct: number;
  avgDetourKm: number;
  avgDetourPct: number;
  maxDetourKm: number;
}

interface CriticalEdgeRow {
  edgePair: string;
  fromName: string;
  toName: string;
  distanceKm: number;
  roadCondition: string;
  disconnectedTargets: number;
  disconnectedNodeCodes: string;
  reassignedTargets: number;
  affectedTargets: number;
  avgDetourKm: number;
  maxDetourKm: number;
  isCutEdge: boolean;
}

const SCALES = [50, 200, 1000] as const;
const REPETITIONS = 30;
const WARMUP_RUNS = 3;
const MONTE_CARLO_TRIALS = 200;
const TRC_POST_IDS = ['TRT-00', 'LWG-00', 'TMB-00', 'SBR-00'] as const;

/** Deterministic Mulberry32 PRNG for reproducible Monte Carlo sampling. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round4(val: number): number {
  return Number(val.toFixed(4));
}

function round2(val: number): number {
  return Number(val.toFixed(2));
}

function computeStats(samples: number[]): SummaryStats {
  const sorted = [...samples].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((acc, v) => acc + v, 0) / n;
  const median = n % 2 === 0 ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2 : sorted[Math.floor(n / 2)];
  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const sd = Math.sqrt(variance);
  const p95Index = Math.min(n - 1, Math.ceil(0.95 * n) - 1);
  const p95 = sorted[p95Index];
  return {
    meanMs: round4(mean),
    medianMs: round4(median),
    sdMs: round4(sd),
    p95Ms: round4(p95),
  };
}

function measureRepeated(fn: () => void, reps = REPETITIONS): SummaryStats {
  for (let w = 0; w < WARMUP_RUNS; w += 1) {
    fn();
  }
  const samples: number[] = [];
  for (let r = 0; r < reps; r += 1) {
    const start = performance.now();
    fn();
    samples.push(performance.now() - start);
  }
  return computeStats(samples);
}

/** Build a deterministic sparse undirected graph (V = n, E ~= 1.5n) for routing benchmarks. */
function buildSyntheticGraph(n: number): {
  graph: RouteGraph;
  adjList: Map<string, Array<{ to: string; weight: number }>>;
} {
  const graph = new RouteGraph();
  const adjList = new Map<string, Array<{ to: string; weight: number }>>();

  for (let i = 0; i < n; i += 1) {
    const id = `V-${i}`;
    graph.addVertex({
      id,
      code: id,
      name: `Vertex ${i}`,
      type: i === 0 ? 'posko' : 'titik_pantau',
      regionId: 'BLK-SYNTH',
      latitude: -7.75 + i * 0.0001,
      longitude: 112.6 + i * 0.0001,
    });
    adjList.set(id, []);
  }

  for (let i = 0; i < n - 1; i += 1) {
    const u = `V-${i}`;
    const v = `V-${i + 1}`;
    const w1 = Number((0.5 + (i % 7) * 0.4).toFixed(2));
    graph.addEdge(u, v, w1, 'Trail');
    adjList.get(u)!.push({ to: v, weight: w1 });
    adjList.get(v)!.push({ to: u, weight: w1 });

    if (i + 3 < n && i % 2 === 0) {
      const vAlt = `V-${i + 3}`;
      const w2 = Number((1.2 + (i % 5) * 0.5).toFixed(2));
      graph.addEdge(u, vAlt, w2, 'Ridge');
      adjList.get(u)!.push({ to: vAlt, weight: w2 });
      adjList.get(vAlt)!.push({ to: u, weight: w2 });
    }
  }

  return { graph, adjList };
}

/** Naive O(V^2) Linear-Scan Dijkstra baseline (without Binary Min-Heap). */
function naiveLinearScanDijkstra(
  adjList: Map<string, Array<{ to: string; weight: number }>>,
  startId: string,
  endId: string,
): number {
  const dist = new Map<string, number>();
  const visited = new Set<string>();
  const vertices = Array.from(adjList.keys());

  for (const v of vertices) {
    dist.set(v, v === startId ? 0 : Number.POSITIVE_INFINITY);
  }

  for (let iter = 0; iter < vertices.length; iter += 1) {
    let minVertex: string | null = null;
    let minDist = Number.POSITIVE_INFINITY;

    for (const v of vertices) {
      if (!visited.has(v)) {
        const d = dist.get(v)!;
        if (d < minDist) {
          minDist = d;
          minVertex = v;
        }
      }
    }

    if (minVertex === null || minVertex === endId) {
      break;
    }

    visited.add(minVertex);
    for (const edge of adjList.get(minVertex) ?? []) {
      if (!visited.has(edge.to)) {
        const alt = minDist + edge.weight;
        if (alt < dist.get(edge.to)!) {
          dist.set(edge.to, alt);
        }
      }
    }
  }

  return dist.get(endId) ?? Number.POSITIVE_INFINITY;
}

function runBaselineComparisons(): {
  comparisons: BaselineComparisonRow[];
  profiles: AdtProfileRow[];
} {
  const comparisons: BaselineComparisonRow[] = [];
  const profiles: AdtProfileRow[] = [];

  for (const n of SCALES) {
    // 1. Queue: ReportQueue (O(1) linked-node) vs Array.shift() (O(n))
    const queuePure = measureRepeated(() => {
      const q = new ReportQueue();
      for (let i = 0; i < n; i += 1) {
        q.enqueue(
          {
            id: `rep_${i}`,
            nodeId: `N-${i % 30}`,
            nodeCode: `N-${i % 30}`,
            nodeName: `Node ${i % 30}`,
            reporterId: 'bench',
            reporterName: 'Benchmark',
            severity: i % 3 === 0 ? 'tinggi' : 'sedang',
            tempC: 45,
            smokePpm: 260,
            humidityPct: 30,
            soilMoisturePct: 24,
            description: `Report #${i}`,
            createdAt: '2026-12-09T00:00:00.000Z',
          },
          true,
        );
      }
      for (let i = 0; i < n; i += 1) {
        q.dequeue();
      }
    });

    const queueBaseline = measureRepeated(() => {
      const arr: Array<{ id: string; nodeId: string; severity: string }> = [];
      for (let i = 0; i < n; i += 1) {
        arr.push({
          id: `rep_${i}`,
          nodeId: `N-${i % 30}`,
          severity: i % 3 === 0 ? 'tinggi' : 'sedang',
        });
      }
      for (let i = 0; i < n; i += 1) {
        arr.shift();
      }
    });

    comparisons.push({
      experiment: 'Queue Enqueue + Dequeue (N ops)',
      datasetSize: n,
      repetitions: REPETITIONS,
      pureAdtLabel: 'ReportQueue (Linked-Node)',
      pureAdtBigO: 'O(1) per op',
      pureMeanMs: queuePure.meanMs,
      pureMedianMs: queuePure.medianMs,
      pureSdMs: queuePure.sdMs,
      pureP95Ms: queuePure.p95Ms,
      baselineLabel: 'Array.shift() Baseline',
      baselineBigO: 'O(n) per dequeue',
      baselineMeanMs: queueBaseline.meanMs,
      baselineMedianMs: queueBaseline.medianMs,
      baselineSdMs: queueBaseline.sdMs,
      baselineP95Ms: queueBaseline.p95Ms,
      speedupRatio: queuePure.meanMs > 0 ? round2(queueBaseline.meanMs / queuePure.meanMs) : 1,
    });

    // 2. Doubly Circular Linked List Insert with duplicate guard: O(1) nodeIndex vs O(n) linear scan
    const llPure = measureRepeated(() => {
      const list = new CircularHotspotLinkedList();
      for (let i = 0; i < n; i += 1) {
        list.insert({
          id: `hs_${i}`,
          nodeId: `N-${i % 30}`,
          nodeCode: `N-${i % 30}`,
          nodeName: `Node ${i % 30}`,
          regionId: 'BLK-BENCH',
          latitude: -7.75,
          longitude: 112.6,
          severity: 'tinggi',
          status: 'aktif',
          tempC: 54,
          smokePpm: 350,
          humidityPct: 24,
          soilMoisturePct: 19,
          assignedResponderId: null,
          assignedResponderName: null,
          lastCheckedAt: '2026-12-09T00:00:00.000Z',
        });
      }
    });

    const llBaseline = measureRepeated(() => {
      const items: Array<{ id: string; tempC: number }> = [];
      for (let i = 0; i < n; i += 1) {
        const id = `hs_${i}`;
        const existing = items.find((item) => item.id === id);
        if (existing) {
          existing.tempC = 54;
        } else {
          items.push({ id, tempC: 54 });
        }
      }
    });

    comparisons.push({
      experiment: 'Hotspot Insert with Duplicate Guard (N ops)',
      datasetSize: n,
      repetitions: REPETITIONS,
      pureAdtLabel: 'CircularHotspotLinkedList (nodeIndex)',
      pureAdtBigO: 'O(1) per insert',
      pureMeanMs: llPure.meanMs,
      pureMedianMs: llPure.medianMs,
      pureSdMs: llPure.sdMs,
      pureP95Ms: llPure.p95Ms,
      baselineLabel: 'Linear-Scan Insert Baseline',
      baselineBigO: 'O(n) per insert',
      baselineMeanMs: llBaseline.meanMs,
      baselineMedianMs: llBaseline.medianMs,
      baselineSdMs: llBaseline.sdMs,
      baselineP95Ms: llBaseline.p95Ms,
      speedupRatio: llPure.meanMs > 0 ? round2(llBaseline.meanMs / llPure.meanMs) : 1,
    });

    // 3. Dijkstra Shortest Path: Binary Min-Heap O((V+E) log V) vs Linear-Scan O(V^2)
    const { graph, adjList } = buildSyntheticGraph(n);
    const dijkstraPure = measureRepeated(() => {
      graph.dijkstra('V-0', `V-${n - 1}`);
    });
    const dijkstraBaseline = measureRepeated(() => {
      naiveLinearScanDijkstra(adjList, 'V-0', `V-${n - 1}`);
    });

    comparisons.push({
      experiment: 'Dijkstra Shortest Path (Sparse Graph)',
      datasetSize: n,
      repetitions: REPETITIONS,
      pureAdtLabel: 'RouteGraph + MinPriorityQueue',
      pureAdtBigO: 'O((V+E) log V)',
      pureMeanMs: dijkstraPure.meanMs,
      pureMedianMs: dijkstraPure.medianMs,
      pureSdMs: dijkstraPure.sdMs,
      pureP95Ms: dijkstraPure.p95Ms,
      baselineLabel: 'Linear-Scan Dijkstra Baseline',
      baselineBigO: 'O(V^2)',
      baselineMeanMs: dijkstraBaseline.meanMs,
      baselineMedianMs: dijkstraBaseline.medianMs,
      baselineSdMs: dijkstraBaseline.sdMs,
      baselineP95Ms: dijkstraBaseline.p95Ms,
      speedupRatio: dijkstraPure.meanMs > 0 ? round2(dijkstraBaseline.meanMs / dijkstraPure.meanMs) : 1,
    });

    // 4. Full 6-ADT Runtime Profile
    const stackStats = measureRepeated(() => {
      const stack = new ActivityUndoStack(n + 10);
      for (let i = 0; i < n; i += 1) {
        stack.push({
          id: `act_${i}`,
          hotspotId: `hs_${i}`,
          nodeId: `N-${i % 30}`,
          nodeCode: `N-${i % 30}`,
          nodeName: `Node ${i % 30}`,
          actorId: 'bench-admin',
          actorName: 'Admin',
          actionType: 'STATUS_CHANGE',
          prevStatus: 'menunggu',
          newStatus: 'aktif',
          timestamp: '2026-12-09T00:00:00.000Z',
        });
      }
      for (let i = 0; i < Math.floor(n / 2); i += 1) stack.pop();
      for (let i = 0; i < Math.floor(n / 4); i += 1) stack.redo();
    });

    const tree = new RegionTree();
    const summaries = new Map<string, NodeHotspotSummary>();
    const kabCount = Math.max(2, Math.floor(Math.sqrt(n)));

    const treeStats = measureRepeated(() => {
      const t = new RegionTree();
      t.setRoot(new RegionTreeNode('REG-ROOT', 'Jawa Timur', 'provinsi'));
      for (let k = 0; k < kabCount; k += 1) {
        t.addChild('REG-ROOT', new RegionTreeNode(`KAB-${k}`, `Kabupaten ${k}`, 'kabupaten'));
      }
      for (let i = 0; i < n; i += 1) {
        const blkId = `BLK-${i}`;
        t.addChild(`KAB-${i % kabCount}`, new RegionTreeNode(blkId, `Blok ${i}`, 'blok_posko'));
        t.attachMonitorNode(blkId, { id: `MON-${i}`, code: `MON-${i}`, name: `Titik ${i}`, type: 'titik_pantau' });
      }
    });

    tree.setRoot(new RegionTreeNode('REG-ROOT', 'Jawa Timur', 'provinsi'));
    for (let k = 0; k < kabCount; k += 1) {
      tree.addChild('REG-ROOT', new RegionTreeNode(`KAB-${k}`, `Kabupaten ${k}`, 'kabupaten'));
    }
    for (let i = 0; i < n; i += 1) {
      const blkId = `BLK-${i}`;
      const monId = `MON-${i}`;
      tree.addChild(`KAB-${i % kabCount}`, new RegionTreeNode(blkId, `Blok ${i}`, 'blok_posko'));
      tree.attachMonitorNode(blkId, { id: monId, code: monId, name: `Titik ${i}`, type: 'titik_pantau' });
      summaries.set(monId, {
        nodeId: monId,
        nodeCode: monId,
        nodeName: `Titik ${i}`,
        activeCount: i % 4 === 0 ? 1 : 0,
        waitingCount: i % 5 === 0 ? 1 : 0,
        extinguishingCount: 0,
        maxSeverity: i % 4 === 0 ? 'tinggi' : null,
        maxTempC: 30 + (i % 35),
        maxSmokePpm: 80 + (i % 300),
      });
    }

    const recursiveStats = measureRepeated(() => {
      tree.countActiveHotspots(tree.root, summaries);
      tree.findMostUrgentRecursive(tree.root, summaries);
      tree.searchPathRecursive(`Titik ${Math.floor(n * 0.75)}`);
    });

    const bfsStats = measureRepeated(() => {
      graph.bfs('V-0', `V-${n - 1}`);
    });

    profiles.push(
      { structure: 'Stack (LIFO)', operation: 'N push + N/2 pop + N/4 redo', bigO: 'O(1)', datasetSize: n, repetitions: REPETITIONS, ...stackStats },
      { structure: 'Queue (FIFO)', operation: 'N enqueue + N dequeue', bigO: 'O(1)', datasetSize: n, repetitions: REPETITIONS, ...queuePure },
      { structure: 'Doubly Circular Linked List', operation: 'N insert (nodeIndex)', bigO: 'O(1)', datasetSize: n, repetitions: REPETITIONS, ...llPure },
      { structure: 'General N-ary Tree', operation: 'Build 3-level hierarchy (N leaves)', bigO: 'O(n)', datasetSize: n, repetitions: REPETITIONS, ...treeStats },
      { structure: 'Recursive Traversal', operation: 'Aggregation + Urgent + DFS Backtracking', bigO: 'O(n)', datasetSize: n, repetitions: REPETITIONS, ...recursiveStats },
      { structure: 'Graph (Dijkstra Min-Heap)', operation: 'Shortest path (V=N, E~=1.5N)', bigO: 'O((V+E) log V)', datasetSize: n, repetitions: REPETITIONS, ...dijkstraPure },
      { structure: 'Graph (BFS)', operation: 'Fewest-hop path (V=N, E~=1.5N)', bigO: 'O(V+E)', datasetSize: n, repetitions: REPETITIONS, ...bfsStats },
    );
  }

  return { comparisons, profiles };
}

function buildTahuraGraph(dataset: TrailDataset): RouteGraph {
  const graph = new RouteGraph();
  for (const node of dataset.nodes) {
    graph.addVertex(node);
  }
  for (const edge of dataset.edges) {
    graph.addEdge(edge.fromNodeId, edge.toNodeId, edge.distanceKm, edge.roadCondition, false);
  }
  return graph;
}

function runTahuraBlockadeExperiments(dataset: TrailDataset): {
  resilience: BlockadeResilienceRow[];
  criticalEdges: CriticalEdgeRow[];
  presetComparison: {
    normal: { distanceKm: number; hops: number; path: string[] };
    blockedPnc01Pnc02: { distanceKm: number; hops: number; path: string[]; detourKm: number; detourPct: number };
  };
} {
  const nodeMap = new Map(dataset.nodes.map((n) => [n.id, n]));
  const postSet = new Set<string>(TRC_POST_IDS);
  const targets = dataset.nodes.filter((n) => !postSet.has(n.id));
  const candidates = TRC_POST_IDS.map((id) => ({ id, originNodeId: id }));

  // 0-edge baseline
  const baseGraph = buildTahuraGraph(dataset);
  const baselineByTarget = new Map<string, { postId: string; distanceKm: number }>();

  for (const target of targets) {
    const res = baseGraph.findNearestOrigin(candidates, target.id);
    if (res.found && res.selected) {
      baselineByTarget.set(target.id, {
        postId: res.selected.id,
        distanceKm: res.selected.result.totalDistanceKm,
      });
    }
  }

  // Preset verification: TRT-00 -> PNC-ARJ normal vs PNC-01 <-> PNC-02 blocked
  const presetNormal = baseGraph.dijkstra('TRT-00', 'PNC-ARJ');
  baseGraph.toggleEdgeBlock('PNC-01', 'PNC-02', true);
  const presetBlocked = baseGraph.dijkstra('TRT-00', 'PNC-ARJ');
  baseGraph.toggleEdgeBlock('PNC-01', 'PNC-02', false);

  const presetDetourKm = round2(presetBlocked.totalDistanceKm - presetNormal.totalDistanceKm);
  const presetDetourPct = round2((presetDetourKm / presetNormal.totalDistanceKm) * 100);

  const resilience: BlockadeResilienceRow[] = [
    {
      blockedEdgeCount: 0,
      mode: 'Baseline (All Open)',
      trials: 1,
      totalTargetEvaluations: targets.length,
      reachableCount: baselineByTarget.size,
      unreachableCount: targets.length - baselineByTarget.size,
      reachabilityRatePct: round2((baselineByTarget.size / targets.length) * 100),
      reassignedPostCount: 0,
      reassignmentRatePct: 0,
      avgDetourKm: 0,
      avgDetourPct: 0,
      maxDetourKm: 0,
    },
  ];

  // Exhaustive 1-edge blockade
  const criticalEdges: CriticalEdgeRow[] = [];
  let oneReachable = 0;
  let oneUnreachable = 0;
  let oneReassigned = 0;
  let oneDetourKmSum = 0;
  let oneDetourPctSum = 0;
  let oneDetourCount = 0;
  let oneMaxDetourKm = 0;

  for (const edge of dataset.edges) {
    const g = buildTahuraGraph(dataset);
    g.toggleEdgeBlock(edge.fromNodeId, edge.toNodeId, true);

    const disconnectedCodes: string[] = [];
    let edgeReassigned = 0;
    let edgeAffected = 0;
    let edgeDetourSum = 0;
    let edgeMaxDetour = 0;

    for (const target of targets) {
      const base = baselineByTarget.get(target.id)!;
      const res = g.findNearestOrigin(candidates, target.id);
      if (!res.found || !res.selected) {
        oneUnreachable += 1;
        disconnectedCodes.push(target.code);
      } else {
        oneReachable += 1;
        const detourKm = Math.max(0, round2(res.selected.result.totalDistanceKm - base.distanceKm));
        const detourPct = base.distanceKm > 0 ? (detourKm / base.distanceKm) * 100 : 0;
        if (res.selected.id !== base.postId) {
          oneReassigned += 1;
          edgeReassigned += 1;
        }
        if (detourKm > 0.001) {
          edgeAffected += 1;
          edgeDetourSum += detourKm;
          if (detourKm > edgeMaxDetour) edgeMaxDetour = detourKm;
          oneDetourKmSum += detourKm;
          oneDetourPctSum += detourPct;
          oneDetourCount += 1;
          if (detourKm > oneMaxDetourKm) oneMaxDetourKm = detourKm;
        }
      }
    }

    criticalEdges.push({
      edgePair: `${edge.fromNodeId} <-> ${edge.toNodeId}`,
      fromName: nodeMap.get(edge.fromNodeId)?.name ?? edge.fromNodeId,
      toName: nodeMap.get(edge.toNodeId)?.name ?? edge.toNodeId,
      distanceKm: edge.distanceKm,
      roadCondition: edge.roadCondition,
      disconnectedTargets: disconnectedCodes.length,
      disconnectedNodeCodes: disconnectedCodes.join('; '),
      reassignedTargets: edgeReassigned,
      affectedTargets: edgeAffected,
      avgDetourKm: edgeAffected > 0 ? round2(edgeDetourSum / edgeAffected) : 0,
      maxDetourKm: round2(edgeMaxDetour),
      isCutEdge: disconnectedCodes.length > 0,
    });
  }

  const totalOneEval = dataset.edges.length * targets.length;
  resilience.push({
    blockedEdgeCount: 1,
    mode: 'Exhaustive (All 31 Edges)',
    trials: dataset.edges.length,
    totalTargetEvaluations: totalOneEval,
    reachableCount: oneReachable,
    unreachableCount: oneUnreachable,
    reachabilityRatePct: round2((oneReachable / totalOneEval) * 100),
    reassignedPostCount: oneReassigned,
    reassignmentRatePct: round2((oneReassigned / oneReachable) * 100),
    avgDetourKm: oneDetourCount > 0 ? round2(oneDetourKmSum / oneDetourCount) : 0,
    avgDetourPct: oneDetourCount > 0 ? round2(oneDetourPctSum / oneDetourCount) : 0,
    maxDetourKm: round2(oneMaxDetourKm),
  });

  // Deterministic seeded Monte Carlo for k = 2 and k = 3 blocked edges
  const rng = createSeededRng(20261209);
  for (const k of [2, 3]) {
    let reachable = 0;
    let unreachable = 0;
    let reassigned = 0;
    let detourKmSum = 0;
    let detourPctSum = 0;
    let detourCount = 0;
    let maxDetourKm = 0;

    for (let t = 0; t < MONTE_CARLO_TRIALS; t += 1) {
      const g = buildTahuraGraph(dataset);
      const pickedIndices = new Set<number>();
      while (pickedIndices.size < k) {
        pickedIndices.add(Math.floor(rng() * dataset.edges.length));
      }
      for (const idx of pickedIndices) {
        const edge = dataset.edges[idx];
        g.toggleEdgeBlock(edge.fromNodeId, edge.toNodeId, true);
      }

      for (const target of targets) {
        const base = baselineByTarget.get(target.id)!;
        const res = g.findNearestOrigin(candidates, target.id);
        if (!res.found || !res.selected) {
          unreachable += 1;
        } else {
          reachable += 1;
          const detourKm = Math.max(0, round2(res.selected.result.totalDistanceKm - base.distanceKm));
          const detourPct = base.distanceKm > 0 ? (detourKm / base.distanceKm) * 100 : 0;
          if (res.selected.id !== base.postId) {
            reassigned += 1;
          }
          if (detourKm > 0.001) {
            detourKmSum += detourKm;
            detourPctSum += detourPct;
            detourCount += 1;
            if (detourKm > maxDetourKm) maxDetourKm = detourKm;
          }
        }
      }
    }

    const totalEval = MONTE_CARLO_TRIALS * targets.length;
    resilience.push({
      blockedEdgeCount: k,
      mode: `Seeded Monte Carlo (${MONTE_CARLO_TRIALS} trials)`,
      trials: MONTE_CARLO_TRIALS,
      totalTargetEvaluations: totalEval,
      reachableCount: reachable,
      unreachableCount: unreachable,
      reachabilityRatePct: round2((reachable / totalEval) * 100),
      reassignedPostCount: reassigned,
      reassignmentRatePct: reachable > 0 ? round2((reassigned / reachable) * 100) : 0,
      avgDetourKm: detourCount > 0 ? round2(detourKmSum / detourCount) : 0,
      avgDetourPct: detourCount > 0 ? round2(detourPctSum / detourCount) : 0,
      maxDetourKm: round2(maxDetourKm),
    });
  }

  // Sort critical edges by highest disconnection impact, then detour impact
  criticalEdges.sort(
    (a, b) =>
      b.disconnectedTargets - a.disconnectedTargets ||
      b.reassignedTargets - a.reassignedTargets ||
      b.maxDetourKm - a.maxDetourKm,
  );

  return {
    resilience,
    criticalEdges,
    presetComparison: {
      normal: {
        distanceKm: presetNormal.totalDistanceKm,
        hops: presetNormal.hopCount,
        path: presetNormal.path,
      },
      blockedPnc01Pnc02: {
        distanceKm: presetBlocked.totalDistanceKm,
        hops: presetBlocked.hopCount,
        path: presetBlocked.path,
        detourKm: presetDetourKm,
        detourPct: presetDetourPct,
      },
    },
  };
}

function toCsv<T extends Record<string, unknown>>(rows: T[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escapeCell = (value: unknown): string => {
    const str = String(value ?? '');
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCell(row[h])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

function main(): void {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const backendDir = resolve(scriptDir, '..');
  const repoRoot = resolve(backendDir, '..');
  const outDir = resolve(repoRoot, 'docs/experiments');
  mkdirSync(outDir, { recursive: true });

  const trailPath = resolve(backendDir, 'prisma/data/trail-geometries.json');
  const trailDataset: TrailDataset = JSON.parse(readFileSync(trailPath, 'utf-8'));

  console.log('Running Experiment 1: Pure ADT vs. Naive Baseline Benchmarks (30 reps, N=50/200/1000)...');
  const { comparisons, profiles } = runBaselineComparisons();

  console.log('Running Experiment 2: Tahura Raden Soerjo Blockade Resilience Analysis (0-3 blocked edges)...');
  const { resilience, criticalEdges, presetComparison } = runTahuraBlockadeExperiments(trailDataset);

  writeFileSync(resolve(outDir, 'adt-baseline-comparison.csv'), toCsv(comparisons), 'utf-8');
  writeFileSync(resolve(outDir, 'adt-profile-summary.csv'), toCsv(profiles), 'utf-8');
  writeFileSync(resolve(outDir, 'tahura-blockade-resilience.csv'), toCsv(resilience), 'utf-8');
  writeFileSync(resolve(outDir, 'tahura-critical-edges.csv'), toCsv(criticalEdges), 'utf-8');

  const summary = {
    generatedAt: new Date().toISOString(),
    environment: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
    },
    parameters: {
      scales: [...SCALES],
      repetitions: REPETITIONS,
      warmupRuns: WARMUP_RUNS,
      monteCarloTrials: MONTE_CARLO_TRIALS,
      tahuraNodes: trailDataset.nodeCount,
      tahuraEdges: trailDataset.edgeCount,
    },
    presetComparison,
    comparisons,
    profiles,
    resilience,
    criticalEdgesSummary: {
      totalEdges: criticalEdges.length,
      cutEdgeCount: criticalEdges.filter((e) => e.isCutEdge).length,
      topCriticalEdges: criticalEdges.slice(0, 8),
    },
  };

  writeFileSync(resolve(outDir, 'paper-experiments-summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf-8');

  console.log(`\nExperiments complete! Files written to ${outDir}:`);
  console.log(' - adt-baseline-comparison.csv');
  console.log(' - adt-profile-summary.csv');
  console.log(' - tahura-blockade-resilience.csv');
  console.log(' - tahura-critical-edges.csv');
  console.log(' - paper-experiments-summary.json');
}

main();
