/**
 * Empirical Load-Test Benchmark Service for all 6 pure Data Structures & Algorithms.
 * Runs isolated in-memory benchmarks using high-resolution `performance.now()`
 * without mutating production SQLite or live singleton state.
 */

import { ActivityUndoStack } from '../data-structures/Stack.js';
import { ReportQueue } from '../data-structures/Queue.js';
import { CircularHotspotLinkedList } from '../data-structures/LinkedList.js';
import { NodeHotspotSummary, RegionTree, RegionTreeNode } from '../data-structures/RegionTree.js';
import { RouteGraph } from '../data-structures/RouteGraph.js';

export interface BenchmarkTierRow {
  datasetSize: number;
  stackMs: number;
  queueMs: number;
  linkedListMs: number;
  treeMs: number;
  recursiveMs: number;
  graphDijkstraMs: number;
  graphBfsMs: number;
  timestamp: string;
}

export interface BenchmarkReport {
  tiers: BenchmarkTierRow[];
  summary: Array<{
    structure: string;
    operation: string;
    bigO: string;
    samplesMs: Record<number, number>;
  }>;
  generatedAt: string;
}

function runSingleTier(n: number): BenchmarkTierRow {
  // 1. Stack (LIFO): N pushes + N/2 pops + N/4 redos
  const stack = new ActivityUndoStack(n + 10);
  const tStack = performance.now();
  for (let i = 0; i < n; i += 1) {
    stack.push({
      id: `act_${i}`,
      hotspotId: `hs_${i}`,
      nodeId: `N-${i % 30}`,
      nodeCode: `N-${i % 30}`,
      nodeName: `Node ${i % 30}`,
      actorId: 'bench-admin',
      actorName: 'Benchmark Admin',
      actionType: 'STATUS_CHANGE',
      prevStatus: 'menunggu',
      newStatus: 'aktif',
      timestamp: '2026-12-08T00:00:00.000Z',
    });
  }
  for (let i = 0; i < Math.floor(n / 2); i += 1) {
    stack.pop();
  }
  for (let i = 0; i < Math.floor(n / 4); i += 1) {
    stack.redo();
  }
  const stackMs = Number((performance.now() - tStack).toFixed(4));

  // 2. Queue (FIFO): N silent enqueues + N/2 dequeues
  const queue = new ReportQueue();
  const tQueue = performance.now();
  for (let i = 0; i < n; i += 1) {
    queue.enqueue(
      {
        id: `rep_${i}`,
        nodeId: `N-${i % 30}`,
        nodeCode: `N-${i % 30}`,
        nodeName: `Node ${i % 30}`,
        reporterId: 'bench-reporter',
        reporterName: 'Benchmark Reporter',
        severity: i % 3 === 0 ? 'tinggi' : i % 3 === 1 ? 'sedang' : 'rendah',
        tempC: 45,
        smokePpm: 260,
        humidityPct: 30,
        soilMoisturePct: 24,
        description: `Benchmark report #${i}`,
        createdAt: '2026-12-08T00:00:00.000Z',
      },
      true,
    );
  }
  for (let i = 0; i < Math.floor(n / 2); i += 1) {
    queue.dequeue();
  }
  const queueMs = Number((performance.now() - tQueue).toFixed(4));

  // 3. Doubly Circular Linked List: N inserts + N cyclic patrol steps + N/4 deletes
  const list = new CircularHotspotLinkedList();
  const tList = performance.now();
  for (let i = 0; i < n; i += 1) {
    list.insert({
      id: `hs_${i}`,
      nodeId: `N-${i % 30}`,
      nodeCode: `N-${i % 30}`,
      nodeName: `Node ${i % 30}`,
      regionId: 'BLK-BENCH',
      latitude: -7.75,
      longitude: 112.6,
      severity: i % 2 === 0 ? 'tinggi' : 'sedang',
      status: 'aktif',
      tempC: 52,
      smokePpm: 340,
      humidityPct: 25,
      soilMoisturePct: 20,
      assignedResponderId: null,
      assignedResponderName: null,
      lastCheckedAt: '2026-12-08T00:00:00.000Z',
    });
  }
  for (let i = 0; i < n; i += 1) {
    list.nextPatrol();
  }
  for (let i = 0; i < Math.floor(n / 4); i += 1) {
    list.delete(`hs_${i}`);
  }
  const linkedListMs = Number((performance.now() - tList).toFixed(4));

  // 4. N-ary RegionTree: Build balanced 3-level hierarchy of N leaf blocks + monitor attachments
  const tree = new RegionTree();
  const root = new RegionTreeNode('REG-ROOT', 'Jawa Timur', 'provinsi');
  tree.setRoot(root);
  const summaries = new Map<string, NodeHotspotSummary>();
  const kabCount = Math.max(2, Math.floor(Math.sqrt(n)));

  const tTree = performance.now();
  for (let k = 0; k < kabCount; k += 1) {
    tree.addChild('REG-ROOT', new RegionTreeNode(`KAB-${k}`, `Kabupaten ${k}`, 'kabupaten'));
  }
  for (let i = 0; i < n; i += 1) {
    const parentId = `KAB-${i % kabCount}`;
    const blkId = `BLK-${i}`;
    tree.addChild(parentId, new RegionTreeNode(blkId, `Blok Hutan ${i}`, 'blok_posko'));
    const nodeId = `MON-${i}`;
    tree.attachMonitorNode(blkId, { id: nodeId, code: nodeId, name: `Titik ${i}`, type: 'titik_pantau' });
    summaries.set(nodeId, {
      nodeId,
      nodeCode: nodeId,
      nodeName: `Titik ${i}`,
      activeCount: i % 4 === 0 ? 1 : 0,
      waitingCount: i % 5 === 0 ? 1 : 0,
      extinguishingCount: 0,
      maxSeverity: i % 4 === 0 ? 'tinggi' : null,
      maxTempC: 30 + (i % 35),
      maxSmokePpm: 80 + (i % 300),
    });
  }
  const treeMs = Number((performance.now() - tTree).toFixed(4));

  // 5. Recursive Algorithms: Postorder aggregation + Most Urgent + DFS Backtracking search
  const tRec = performance.now();
  tree.countActiveHotspots(tree.root, summaries);
  tree.findMostUrgentRecursive(tree.root, summaries);
  tree.searchPathRecursive(`Titik ${Math.floor(n * 0.75)}`);
  const recursiveMs = Number((performance.now() - tRec).toFixed(4));

  // 6. Weighted RouteGraph: Build sparse mountain trail graph (V = n, E ≈ 2n) & run Dijkstra + BFS
  const graph = new RouteGraph();
  for (let i = 0; i < n; i += 1) {
    graph.addVertex({
      id: `V-${i}`,
      code: `V-${i}`,
      name: `Simpul ${i}`,
      type: i === 0 ? 'posko' : 'titik_pantau',
      regionId: 'BLK-BENCH',
      latitude: -7.75 + i * 0.0001,
      longitude: 112.6 + i * 0.0001,
    });
  }
  for (let i = 0; i < n - 1; i += 1) {
    graph.addEdge(`V-${i}`, `V-${i + 1}`, Number((0.5 + (i % 7) * 0.4).toFixed(2)), 'Setapak');
    if (i + 3 < n && i % 2 === 0) {
      graph.addEdge(`V-${i}`, `V-${i + 3}`, Number((1.2 + (i % 5) * 0.5).toFixed(2)), 'Punggungan');
    }
  }

  const tDijkstra = performance.now();
  graph.dijkstra('V-0', `V-${n - 1}`);
  const graphDijkstraMs = Number((performance.now() - tDijkstra).toFixed(4));

  const tBfs = performance.now();
  graph.bfs('V-0', `V-${n - 1}`);
  const graphBfsMs = Number((performance.now() - tBfs).toFixed(4));

  return {
    datasetSize: n,
    stackMs,
    queueMs,
    linkedListMs,
    treeMs,
    recursiveMs,
    graphDijkstraMs,
    graphBfsMs,
    timestamp: new Date().toISOString(),
  };
}

export function runDataStructureBenchmarks(sizes: number[] = [50, 200, 1000]): BenchmarkReport {
  const safeSizes = sizes
    .map((s) => Math.max(10, Math.min(2000, Math.floor(s))))
    .filter((v, idx, arr) => arr.indexOf(v) === idx);

  const tiers = safeSizes.map((n) => runSingleTier(n));

  const pick = (getter: (r: BenchmarkTierRow) => number) => {
    const map: Record<number, number> = {};
    for (const row of tiers) {
      map[row.datasetSize] = getter(row);
    }
    return map;
  };

  return {
    tiers,
    summary: [
      {
        structure: 'Stack (Linked-Node LIFO)',
        operation: 'N push + N/2 pop + N/4 redo',
        bigO: 'O(1) per operasi',
        samplesMs: pick((r) => r.stackMs),
      },
      {
        structure: 'Queue (Head-Tail FIFO)',
        operation: 'N enqueue + N/2 dequeue',
        bigO: 'O(1) per operasi',
        samplesMs: pick((r) => r.queueMs),
      },
      {
        structure: 'Doubly Circular Linked List',
        operation: 'N insert + N nextPatrol + N/4 delete',
        bigO: 'insert/next O(1), delete O(n)',
        samplesMs: pick((r) => r.linkedListMs),
      },
      {
        structure: 'General N-ary Tree',
        operation: 'Konstruksi hierarki N simpul + titik pantau',
        bigO: 'O(n) pencarian induk',
        samplesMs: pick((r) => r.treeMs),
      },
      {
        structure: 'Rekursif (Postorder + Backtracking)',
        operation: 'Agregasi + Titik Mendesak + Cari Jalur DFS',
        bigO: 'O(n) waktu, O(h) call stack',
        samplesMs: pick((r) => r.recursiveMs),
      },
      {
        structure: 'RouteGraph — Dijkstra (Min-Heap)',
        operation: 'Rute terpendek berbobot (V = N, E ≈ 1.5N)',
        bigO: 'O((V + E) log V)',
        samplesMs: pick((r) => r.graphDijkstraMs),
      },
      {
        structure: 'RouteGraph — BFS (Linked Queue)',
        operation: 'Rute hop tersedikit (V = N, E ≈ 1.5N)',
        bigO: 'O(V + E)',
        samplesMs: pick((r) => r.graphBfsMs),
      },
    ],
    generatedAt: new Date().toISOString(),
  };
}
