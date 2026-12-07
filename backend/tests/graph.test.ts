import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { MinPriorityQueue } from '../src/data-structures/MinPriorityQueue.js';
import { RouteGraph } from '../src/data-structures/RouteGraph.js';

function buildArjunoGraph(): RouteGraph {
  const graph = new RouteGraph();
  const nodes = [
    { id: 'TRT-00', code: 'TRT-00', name: 'Pos Pendakian Tretes', type: 'posko' as const, regionId: 'BLK-TRT', latitude: -7.70438, longitude: 112.62720 },
    { id: 'TRT-01', code: 'TRT-01', name: 'Pos 1 Pet Bocor', type: 'titik_pantau' as const, regionId: 'BLK-TRT', latitude: -7.70245, longitude: 112.62703 },
    { id: 'TRT-02', code: 'TRT-02', name: 'Pos 2 Kopkopan', type: 'titik_pantau' as const, regionId: 'BLK-TRT', latitude: -7.72220, longitude: 112.61675 },
    { id: 'PNC-01', code: 'PNC-01', name: 'Pos 3 Camp Pondokan', type: 'persimpangan' as const, regionId: 'BLK-PNC', latitude: -7.74342, longitude: 112.59487 },
    { id: 'PNC-02', code: 'PNC-02', name: 'Camp 2 Lembah Kijang', type: 'persimpangan' as const, regionId: 'BLK-PNC', latitude: -7.75073, longitude: 112.59662 },
    { id: 'SBR-04', code: 'SBR-04', name: 'Camp Lembah Lengkean', type: 'persimpangan' as const, regionId: 'BLK-SBR', latitude: -7.74586, longitude: 112.57974 },
    { id: 'PNC-K1', code: 'PNC-K1', name: 'Puncak Kembar 1', type: 'persimpangan' as const, regionId: 'BLK-SBR', latitude: -7.74296, longitude: 112.57805 },
    { id: 'PNC-K2', code: 'PNC-K2', name: 'Puncak Kembar 2', type: 'persimpangan' as const, regionId: 'BLK-SBR', latitude: -7.74980, longitude: 112.58143 },
    { id: 'PNC-ARJ', code: 'PNC-ARJ', name: 'Puncak Arjuno', type: 'persimpangan' as const, regionId: 'BLK-PNC', latitude: -7.76454, longitude: 112.59292 },
    { id: 'ISOLATED', code: 'ISO-01', name: 'Isolated Node', type: 'titik_pantau' as const, regionId: 'BLK-PNC', latitude: -7.79, longitude: 112.50 },
  ];
  for (const n of nodes) graph.addVertex(n);

  graph.addEdge('TRT-00', 'TRT-01', 0.27);
  graph.addEdge('TRT-01', 'TRT-02', 3.09);
  graph.addEdge('TRT-02', 'PNC-01', 4.22);
  graph.addEdge('PNC-01', 'PNC-02', 1.04);
  graph.addEdge('PNC-01', 'PNC-K1', 2.32);
  graph.addEdge('PNC-02', 'PNC-ARJ', 1.99);
  graph.addEdge('PNC-02', 'PNC-K2', 2.10);
  graph.addEdge('SBR-04', 'PNC-K1', 0.47);
  graph.addEdge('SBR-04', 'PNC-K2', 0.60);
  graph.addEdge('PNC-K2', 'PNC-ARJ', 2.59);

  return graph;
}

describe('MinPriorityQueue (Binary Min-Heap)', () => {
  it('extracts items in ascending priority order', () => {
    const pq = new MinPriorityQueue<string>();
    pq.enqueue('C', 5.4);
    pq.enqueue('A', 1.2);
    pq.enqueue('D', 8.9);
    pq.enqueue('B', 2.5);

    expect(pq.dequeue()?.value).toBe('A');
    expect(pq.dequeue()?.value).toBe('B');
    expect(pq.dequeue()?.value).toBe('C');
    expect(pq.dequeue()?.value).toBe('D');
    expect(pq.dequeue()).toBeNull();
  });
});

describe('RouteGraph (Adjacency List + Dijkstra/BFS/DFS + Edge Blockade)', () => {
  it('computes exact Tahura Raden Soerjo TRC response route (10.61 km, 5 hops)', () => {
    const graph = buildArjunoGraph();
    const res = graph.dijkstra('TRT-00', 'PNC-ARJ');

    expect(res.found).toBe(true);
    expect(res.path).toEqual(['TRT-00', 'TRT-01', 'TRT-02', 'PNC-01', 'PNC-02', 'PNC-ARJ']);
    expect(res.totalDistanceKm).toBe(10.61);
    expect(res.hopCount).toBe(5);
  });

  it('reroutes automatically to 13.56 km (7 hops) when PNC-01 <-> PNC-02 is blocked', () => {
    const graph = buildArjunoGraph();
    graph.toggleEdgeBlock('PNC-01', 'PNC-02', true);

    const rerouted = graph.dijkstra('TRT-00', 'PNC-ARJ');
    expect(rerouted.found).toBe(true);
    expect(rerouted.path).toEqual([
      'TRT-00',
      'TRT-01',
      'TRT-02',
      'PNC-01',
      'PNC-K1',
      'SBR-04',
      'PNC-K2',
      'PNC-ARJ',
    ]);
    expect(rerouted.totalDistanceKm).toBe(13.56);
    expect(rerouted.hopCount).toBe(7);

    // Unblocking restores optimal route
    graph.unblockAllEdges();
    expect(graph.dijkstra('TRT-00', 'PNC-ARJ').totalDistanceKm).toBe(10.61);
  });

  it('handles disconnected graphs and total blockades safely with found: false', () => {
    const graph = buildArjunoGraph();
    expect(graph.dijkstra('TRT-00', 'ISOLATED').found).toBe(false);
    expect(graph.bfs('TRT-00', 'ISOLATED').found).toBe(false);
    expect(graph.dfs('TRT-00', 'ISOLATED').found).toBe(false);

    graph.toggleEdgeBlock('TRT-00', 'TRT-01', true);
    expect(graph.dijkstra('TRT-00', 'PNC-ARJ').found).toBe(false);
  });

  it('counts alternative simple paths and compares BFS/DFS/Dijkstra', () => {
    const graph = buildArjunoGraph();
    const comparison = graph.compareAlgorithms('TRT-00', 'PNC-ARJ');

    expect(comparison.dijkstra.found).toBe(true);
    expect(comparison.bfs.found).toBe(true);
    expect(comparison.dfs.found).toBe(true);
    expect(comparison.alternatives.count).toBeGreaterThanOrEqual(2);
  });
});

describe('Pre-baked OSM Trail Geometries Dataset (Issue 4)', () => {
  const raw = readFileSync(new URL('../prisma/data/trail-geometries.json', import.meta.url), 'utf-8');
  const dataset = JSON.parse(raw) as {
    nodeCount: number;
    edgeCount: number;
    nodes: Array<{
      id: string;
      code: string;
      name: string;
      type: 'posko' | 'persimpangan' | 'titik_pantau';
      regionId: string;
      latitude: number;
      longitude: number;
    }>;
    edges: Array<{
      fromNodeId: string;
      toNodeId: string;
      distanceKm: number;
      roadCondition: string;
      geometry: [number, number][];
    }>;
  };

  it('loads 30 aligned nodes and 31 weighted edges with valid polylines', () => {
    expect(dataset.nodes.length).toBe(30);
    expect(dataset.edges.length).toBe(31);

    const nodeMap = new Map(dataset.nodes.map((n) => [n.id, n]));
    for (const edge of dataset.edges) {
      const u = nodeMap.get(edge.fromNodeId);
      const v = nodeMap.get(edge.toNodeId);
      expect(u).toBeDefined();
      expect(v).toBeDefined();
      expect(edge.distanceKm).toBeGreaterThan(0);
      expect(edge.geometry.length).toBeGreaterThanOrEqual(2);
      expect(edge.geometry[0]).toEqual([u!.latitude, u!.longitude]);
      expect(edge.geometry[edge.geometry.length - 1]).toEqual([v!.latitude, v!.longitude]);
    }
  });

  it('routes TRT-00 -> PNC-ARJ through real ridge junction PNC-J1 and reroutes on blockade', () => {
    const graph = new RouteGraph();
    for (const n of dataset.nodes) graph.addVertex(n);
    for (const e of dataset.edges) graph.addEdge(e.fromNodeId, e.toNodeId, e.distanceKm, e.roadCondition);

    const normal = graph.dijkstra('TRT-00', 'PNC-ARJ');
    expect(normal.found).toBe(true);
    expect(normal.path).toEqual(["TRT-00", "TRT-01", "TRT-02", "PNC-01", "PNC-02", "PNC-J1", "PNC-ARJ"]);
    expect(normal.totalDistanceKm).toBe(11.99);

    graph.toggleEdgeBlock('PNC-01', 'PNC-02', true);
    const rerouted = graph.dijkstra('TRT-00', 'PNC-ARJ');
    expect(rerouted.found).toBe(true);
    expect(rerouted.path).toEqual(["TRT-00", "TRT-01", "TRT-02", "PNC-01", "PNC-K1", "SBR-04", "PNC-K2", "PNC-J1", "PNC-ARJ"]);
    expect(rerouted.totalDistanceKm).toBe(15.59);
  });

  it('supports Lawang eastern bypass LWG-02 <-> LWG-04 and falls back via Sabana when bypass is blocked', () => {
    const graph = new RouteGraph();
    for (const n of dataset.nodes) graph.addVertex(n);
    for (const e of dataset.edges) graph.addEdge(e.fromNodeId, e.toNodeId, e.distanceKm, e.roadCondition);

    const viaBypass = graph.dijkstra('LWG-02', 'LWG-04');
    expect(viaBypass.found).toBe(true);
    expect(viaBypass.path).toEqual(['LWG-02', 'LWG-04']);
    expect(viaBypass.totalDistanceKm).toBe(1.61);

    graph.toggleEdgeBlock('LWG-02', 'LWG-04', true);
    const viaSabana = graph.dijkstra('LWG-02', 'LWG-04');
    expect(viaSabana.found).toBe(true);
    expect(viaSabana.path).toEqual(['LWG-02', 'LWG-03', 'LWG-04']);
    expect(viaSabana.totalDistanceKm).toBe(1.71);
  });

  it('selects nearest responder post via Dijkstra and handles blockades & hop tie-breakers (Issue 5)', () => {
    const graph = new RouteGraph();
    for (const n of dataset.nodes) graph.addVertex(n);
    for (const e of dataset.edges) graph.addEdge(e.fromNodeId, e.toNodeId, e.distanceKm, e.roadCondition);

    const posts = [
      { id: 'resp-trt', originNodeId: 'TRT-00' },
      { id: 'resp-lwg', originNodeId: 'LWG-00' },
      { id: 'resp-tmb', originNodeId: 'TMB-00' },
      { id: 'resp-sbr', originNodeId: 'SBR-00' },
    ];

    // Target on Lawang trail should pick Lawang post
    const forLawang = graph.findNearestOrigin(posts, 'LWG-03');
    expect(forLawang.found).toBe(true);
    expect(forLawang.selected?.id).toBe('resp-lwg');
    expect(forLawang.selected?.originNodeId).toBe('LWG-00');

    // Target on Tambaksari trail should pick Tambaksari post (1.74 km)
    const forTambaksari = graph.findNearestOrigin(posts, 'TMB-01');
    expect(forTambaksari.found).toBe(true);
    expect(forTambaksari.selected?.id).toBe('resp-tmb');
    expect(forTambaksari.selected?.originNodeId).toBe('TMB-00');
    expect(forTambaksari.selected?.result.totalDistanceKm).toBe(1.74);

    // Ridge junction PNC-J2 is slightly closer from Tambaksari (8.40 km) than Lawang (8.52 km)
    const forRidgeJ2 = graph.findNearestOrigin(posts, 'PNC-J2');
    expect(forRidgeJ2.found).toBe(true);
    expect(forRidgeJ2.selected?.id).toBe('resp-tmb');
    expect(forRidgeJ2.selected?.result.totalDistanceKm).toBe(8.4);

    // Target on Sumberbrantas trail should pick Sumberbrantas post
    const forSbr = graph.findNearestOrigin(posts, 'SBR-02');
    expect(forSbr.found).toBe(true);
    expect(forSbr.selected?.id).toBe('resp-sbr');
    expect(forSbr.selected?.originNodeId).toBe('SBR-00');

    // Block Lawang exit edge -> should automatically fall back to next nearest reachable post
    graph.toggleEdgeBlock('LWG-00', 'LWG-01', true);
    const reroutedLawang = graph.findNearestOrigin(posts, 'LWG-03');
    expect(reroutedLawang.found).toBe(true);
    expect(reroutedLawang.selected?.id).not.toBe('resp-lwg');

    // Block all access to LWG-03 -> should return found: false cleanly
    graph.toggleEdgeBlock('LWG-02', 'LWG-03', true);
    graph.toggleEdgeBlock('LWG-03', 'LWG-04', true);
    const unreachable = graph.findNearestOrigin(posts, 'LWG-03');
    expect(unreachable.found).toBe(false);
    expect(unreachable.selected).toBeNull();

    // Tie-breaker test: equal totalDistanceKm prefers fewer hops
    const tieGraph = new RouteGraph();
    tieGraph.addVertex({ id: 'A', code: 'A', name: 'Post A', type: 'posko', regionId: 'R', latitude: 0, longitude: 0 });
    tieGraph.addVertex({ id: 'B', code: 'B', name: 'Post B', type: 'posko', regionId: 'R', latitude: 0, longitude: 1 });
    tieGraph.addVertex({ id: 'M', code: 'M', name: 'Mid', type: 'persimpangan', regionId: 'R', latitude: 0, longitude: 2 });
    tieGraph.addVertex({ id: 'T', code: 'T', name: 'Target', type: 'titik_pantau', regionId: 'R', latitude: 0, longitude: 3 });
    tieGraph.addEdge('A', 'M', 2.0);
    tieGraph.addEdge('M', 'T', 2.0); // 4.0 km, 2 hops
    tieGraph.addEdge('B', 'T', 4.0); // 4.0 km, 1 hop

    const tieResult = tieGraph.findNearestOrigin(
      [
        { id: 'post-a', originNodeId: 'A' },
        { id: 'post-b', originNodeId: 'B' },
      ],
      'T',
    );
    expect(tieResult.found).toBe(true);
    expect(tieResult.selected?.id).toBe('post-b');
    expect(tieResult.selected?.result.hopCount).toBe(1);
  });
});
