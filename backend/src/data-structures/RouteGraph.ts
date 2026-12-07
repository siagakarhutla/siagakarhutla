/**
 * Pure Weighted Undirected Graph (`RouteGraph`) using an Adjacency List (`Map<string, GraphEdgeEntry[]>`).
 * Supports:
 *  - Dijkstra's shortest path via Binary Min-Heap (`MinPriorityQueue`): O((V + E) log V)
 *  - Breadth-First Search (BFS) via Linked Queue for fewest hops: O(V + E)
 *  - Depth-First Search (DFS) for alternative route discovery: O(V + E)
 *  - Recursive DFS backtracking for counting alternative paths (with safe depth cap)
 *  - Dynamic edge blockade (`isBlocked`) with safe disconnected-graph handling (`found: false`)
 */

import { MinPriorityQueue } from './MinPriorityQueue.js';

export interface GraphVertex {
  id: string;
  code: string;
  name: string;
  type: 'posko' | 'persimpangan' | 'titik_pantau';
  regionId: string;
  latitude: number;
  longitude: number;
}

export interface GraphEdgeEntry {
  edgeId: string;
  to: string;
  weightKm: number;
  roadCondition: string;
  isBlocked: boolean;
}

export interface UndirectedEdgeSummary {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  distanceKm: number;
  roadCondition: string;
  isBlocked: boolean;
}

export interface RouteAlgorithmResult {
  algorithm: 'dijkstra' | 'bfs' | 'dfs';
  found: boolean;
  startId: string;
  endId: string;
  path: string[];
  pathDetails: Array<{ id: string; code: string; name: string; latitude: number; longitude: number }>;
  totalDistanceKm: number;
  hopCount: number;
  visitedCount: number;
  stepCount: number;
  executionTimeMs: number;
  message?: string;
}

export interface AlternativePathsResult {
  count: number;
  capped: boolean;
  samplePaths: string[][];
  stepCount: number;
  executionTimeMs: number;
}

export interface NearestOriginCandidate {
  id: string;
  originNodeId: string;
}

export interface NearestOriginEvaluation {
  id: string;
  originNodeId: string;
  result: RouteAlgorithmResult;
}

export interface NearestOriginResult {
  found: boolean;
  targetNodeId: string;
  selected: NearestOriginEvaluation | null;
  evaluations: NearestOriginEvaluation[];
}

/** Lightweight internal linked-node FIFO queue for BFS to avoid Array.shift(). */
class BfsQueueNode<T> {
  public value: T;
  public next: BfsQueueNode<T> | null = null;
  constructor(value: T) {
    this.value = value;
  }
}

class BfsQueue<T> {
  private head: BfsQueueNode<T> | null = null;
  private tail: BfsQueueNode<T> | null = null;
  private _size = 0;

  public enqueue(value: T): void {
    const node = new BfsQueueNode(value);
    if (!this.tail) {
      this.head = node;
      this.tail = node;
    } else {
      this.tail.next = node;
      this.tail = node;
    }
    this._size += 1;
  }

  public dequeue(): T | null {
    if (!this.head) return null;
    const val = this.head.value;
    this.head = this.head.next;
    if (!this.head) this.tail = null;
    this._size -= 1;
    return val;
  }

  public isEmpty(): boolean {
    return this._size === 0;
  }
}

export class RouteGraph {
  private vertices = new Map<string, GraphVertex>();
  private adjacencyList = new Map<string, GraphEdgeEntry[]>();
  private edgeList = new Map<string, UndirectedEdgeSummary>();

  private makeEdgeKey(u: string, v: string): string {
    return u < v ? `${u}::${v}` : `${v}::${u}`;
  }

  /** Add a vertex to the graph. */
  public addVertex(vertex: GraphVertex): void {
    this.vertices.set(vertex.id, vertex);
    if (!this.adjacencyList.has(vertex.id)) {
      this.adjacencyList.set(vertex.id, []);
    }
  }

  /** Add an undirected positive-weight edge between u and v. */
  public addEdge(
    u: string,
    v: string,
    weightKm: number,
    roadCondition = 'Jalur hutan',
    isBlocked = false,
    edgeId?: string,
  ): void {
    if (weightKm <= 0) {
      throw new Error(`Edge weight must be positive (received ${weightKm} for ${u} <-> ${v})`);
    }
    if (!this.adjacencyList.has(u) || !this.adjacencyList.has(v)) {
      throw new Error(`Both vertices (${u}, ${v}) must exist before adding an edge.`);
    }

    const key = this.makeEdgeKey(u, v);
    const id = edgeId ?? key;

    // Remove existing entry if re-adding
    const uList = this.adjacencyList.get(u)!.filter((e) => e.to !== v);
    const vList = this.adjacencyList.get(v)!.filter((e) => e.to !== u);

    uList.push({ edgeId: id, to: v, weightKm, roadCondition, isBlocked });
    vList.push({ edgeId: id, to: u, weightKm, roadCondition, isBlocked });

    this.adjacencyList.set(u, uList);
    this.adjacencyList.set(v, vList);
    this.edgeList.set(key, {
      id,
      fromNodeId: u,
      toNodeId: v,
      distanceKm: weightKm,
      roadCondition,
      isBlocked,
    });
  }

  /** Toggle or explicitly set road blockade status on an undirected edge. */
  public toggleEdgeBlock(u: string, v: string, forceState?: boolean): UndirectedEdgeSummary | null {
    const key = this.makeEdgeKey(u, v);
    const summary = this.edgeList.get(key);
    if (!summary) return null;

    const nextBlocked = typeof forceState === 'boolean' ? forceState : !summary.isBlocked;
    summary.isBlocked = nextBlocked;

    const uEdge = this.adjacencyList.get(u)?.find((e) => e.to === v);
    const vEdge = this.adjacencyList.get(v)?.find((e) => e.to === u);
    if (uEdge) uEdge.isBlocked = nextBlocked;
    if (vEdge) vEdge.isBlocked = nextBlocked;

    return { ...summary };
  }

  /** Re-open all blocked edges in the graph. */
  public unblockAllEdges(): number {
    let count = 0;
    for (const summary of this.edgeList.values()) {
      if (summary.isBlocked) {
        this.toggleEdgeBlock(summary.fromNodeId, summary.toNodeId, false);
        count += 1;
      }
    }
    return count;
  }

  public getVertex(id: string): GraphVertex | undefined {
    return this.vertices.get(id);
  }

  public getVertices(): GraphVertex[] {
    return Array.from(this.vertices.values());
  }

  public getEdges(): UndirectedEdgeSummary[] {
    return Array.from(this.edgeList.values());
  }

  public getAdjacencyList(): Record<string, GraphEdgeEntry[]> {
    const obj: Record<string, GraphEdgeEntry[]> = {};
    for (const [k, v] of this.adjacencyList.entries()) {
      obj[k] = v.map((edge) => ({ ...edge }));
    }
    return obj;
  }

  public clear(): void {
    this.vertices.clear();
    this.adjacencyList.clear();
    this.edgeList.clear();
  }

  private buildPathDetails(path: string[]) {
    return path
      .map((id) => this.vertices.get(id))
      .filter((v): v is GraphVertex => Boolean(v))
      .map((v) => ({
        id: v.id,
        code: v.code,
        name: v.name,
        latitude: v.latitude,
        longitude: v.longitude,
      }));
  }

  private calculatePathDistance(path: string[]): number {
    let total = 0;
    for (let i = 0; i < path.length - 1; i += 1) {
      const neighbors = this.adjacencyList.get(path[i]) ?? [];
      const edge = neighbors.find((e) => e.to === path[i + 1] && !e.isBlocked);
      if (edge) total += edge.weightKm;
    }
    return Number(total.toFixed(2));
  }

  /**
   * Dijkstra's Shortest Path using Binary Min-Heap (`MinPriorityQueue`).
   * Finds minimum physical distance (km) while avoiding blocked edges.
   */
  public dijkstra(startId: string, endId: string): RouteAlgorithmResult {
    const start = performance.now();

    if (!this.vertices.has(startId) || !this.vertices.has(endId)) {
      return {
        algorithm: 'dijkstra',
        found: false,
        startId,
        endId,
        path: [],
        pathDetails: [],
        totalDistanceKm: 0,
        hopCount: 0,
        visitedCount: 0,
        stepCount: 1,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
        message: 'Simpul asal atau tujuan tidak ditemukan pada graf.',
      };
    }

    const distances = new Map<string, number>();
    const previous = new Map<string, string | null>();
    const visited = new Set<string>();
    const pq = new MinPriorityQueue<string>();

    for (const vertexId of this.vertices.keys()) {
      distances.set(vertexId, Infinity);
      previous.set(vertexId, null);
    }

    distances.set(startId, 0);
    pq.enqueue(startId, 0);

    let stepCount = 0;

    while (!pq.isEmpty()) {
      const current = pq.dequeue()!;
      const u = current.value;
      stepCount += 1;

      if (visited.has(u)) continue;
      visited.add(u);

      if (u === endId) break;

      const neighbors = this.adjacencyList.get(u) ?? [];
      for (const edge of neighbors) {
        stepCount += 1;
        if (edge.isBlocked || visited.has(edge.to)) continue;

        const altDistance = (distances.get(u) ?? Infinity) + edge.weightKm;
        if (altDistance < (distances.get(edge.to) ?? Infinity)) {
          distances.set(edge.to, altDistance);
          previous.set(edge.to, u);
          pq.enqueue(edge.to, altDistance);
        }
      }
    }

    const finalDistance = distances.get(endId) ?? Infinity;
    if (!Number.isFinite(finalDistance)) {
      return {
        algorithm: 'dijkstra',
        found: false,
        startId,
        endId,
        path: [],
        pathDetails: [],
        totalDistanceKm: 0,
        hopCount: 0,
        visitedCount: visited.size,
        stepCount: stepCount + pq.operationSteps,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
        message: 'Tidak ada rute yang dapat dilalui (graf terputus atau seluruh jalur terblokir).',
      };
    }

    const path: string[] = [];
    let curr: string | null = endId;
    while (curr !== null) {
      path.push(curr);
      curr = previous.get(curr) ?? null;
    }
    path.reverse();

    return {
      algorithm: 'dijkstra',
      found: true,
      startId,
      endId,
      path,
      pathDetails: this.buildPathDetails(path),
      totalDistanceKm: Number(finalDistance.toFixed(2)),
      hopCount: Math.max(0, path.length - 1),
      visitedCount: visited.size,
      stepCount: stepCount + pq.operationSteps,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  /**
   * Breadth-First Search (BFS) using Linked-Node FIFO Queue.
   * Finds the path with the fewest edges (hops), ignoring edge weights.
   */
  public bfs(startId: string, endId: string): RouteAlgorithmResult {
    const start = performance.now();

    if (!this.vertices.has(startId) || !this.vertices.has(endId)) {
      return {
        algorithm: 'bfs',
        found: false,
        startId,
        endId,
        path: [],
        pathDetails: [],
        totalDistanceKm: 0,
        hopCount: 0,
        visitedCount: 0,
        stepCount: 1,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
        message: 'Simpul asal atau tujuan tidak ditemukan pada graf.',
      };
    }

    const queue = new BfsQueue<string>();
    const visited = new Set<string>([startId]);
    const previous = new Map<string, string | null>([[startId, null]]);
    queue.enqueue(startId);

    let stepCount = 0;
    let found = false;

    while (!queue.isEmpty()) {
      const u = queue.dequeue()!;
      stepCount += 1;

      if (u === endId) {
        found = true;
        break;
      }

      const neighbors = this.adjacencyList.get(u) ?? [];
      for (const edge of neighbors) {
        stepCount += 1;
        if (edge.isBlocked || visited.has(edge.to)) continue;
        visited.add(edge.to);
        previous.set(edge.to, u);
        queue.enqueue(edge.to);
      }
    }

    if (!found) {
      return {
        algorithm: 'bfs',
        found: false,
        startId,
        endId,
        path: [],
        pathDetails: [],
        totalDistanceKm: 0,
        hopCount: 0,
        visitedCount: visited.size,
        stepCount,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
        message: 'Tidak ada jalur BFS yang terhubung.',
      };
    }

    const path: string[] = [];
    let curr: string | null = endId;
    while (curr !== null) {
      path.push(curr);
      curr = previous.get(curr) ?? null;
    }
    path.reverse();

    return {
      algorithm: 'bfs',
      found: true,
      startId,
      endId,
      path,
      pathDetails: this.buildPathDetails(path),
      totalDistanceKm: this.calculatePathDistance(path),
      hopCount: Math.max(0, path.length - 1),
      visitedCount: visited.size,
      stepCount,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  /**
   * Depth-First Search (DFS) for discovering an alternative exploration path.
   */
  public dfs(startId: string, endId: string): RouteAlgorithmResult {
    const start = performance.now();

    if (!this.vertices.has(startId) || !this.vertices.has(endId)) {
      return {
        algorithm: 'dfs',
        found: false,
        startId,
        endId,
        path: [],
        pathDetails: [],
        totalDistanceKm: 0,
        hopCount: 0,
        visitedCount: 0,
        stepCount: 1,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
        message: 'Simpul asal atau tujuan tidak ditemukan pada graf.',
      };
    }

    const visited = new Set<string>();
    const path: string[] = [];
    let stepCount = 0;

    const explore = (u: string): boolean => {
      visited.add(u);
      path.push(u);
      stepCount += 1;

      if (u === endId) return true;

      const neighbors = this.adjacencyList.get(u) ?? [];
      for (const edge of neighbors) {
        stepCount += 1;
        if (edge.isBlocked || visited.has(edge.to)) continue;
        if (explore(edge.to)) return true;
      }

      path.pop(); // Backtrack
      return false;
    };

    const found = explore(startId);

    return {
      algorithm: 'dfs',
      found,
      startId,
      endId,
      path: found ? path : [],
      pathDetails: found ? this.buildPathDetails(path) : [],
      totalDistanceKm: found ? this.calculatePathDistance(path) : 0,
      hopCount: found ? Math.max(0, path.length - 1) : 0,
      visitedCount: visited.size,
      stepCount,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
      message: found ? undefined : 'Tidak ada jalur DFS yang terhubung.',
    };
  }

  /**
   * Count simple alternative paths between startId and endId via recursive DFS backtracking
   * with safe depth and path caps to prevent exponential blowup.
   */
  public countAlternativePaths(
    startId: string,
    endId: string,
    maxDepth = 12,
    maxPaths = 30,
  ): AlternativePathsResult {
    const start = performance.now();
    if (!this.vertices.has(startId) || !this.vertices.has(endId)) {
      return {
        count: 0,
        capped: false,
        samplePaths: [],
        stepCount: 1,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      };
    }

    const visited = new Set<string>([startId]);
    const currentPath: string[] = [startId];
    const samplePaths: string[][] = [];
    let count = 0;
    let capped = false;
    let stepCount = 0;

    const backtrack = (u: string, depth: number): void => {
      if (capped) return;
      stepCount += 1;

      if (u === endId) {
        count += 1;
        if (samplePaths.length < 5) {
          samplePaths.push([...currentPath]);
        }
        if (count >= maxPaths) {
          capped = true;
        }
        return;
      }

      if (depth >= maxDepth) return;

      const neighbors = this.adjacencyList.get(u) ?? [];
      for (const edge of neighbors) {
        if (edge.isBlocked || visited.has(edge.to)) continue;
        visited.add(edge.to);
        currentPath.push(edge.to);
        backtrack(edge.to, depth + 1);
        currentPath.pop();
        visited.delete(edge.to);
        if (capped) return;
      }
    };

    backtrack(startId, 0);

    return {
      count,
      capped,
      samplePaths,
      stepCount,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  /**
   * Evaluate Dijkstra's shortest path from multiple candidate origins to a single target node.
   * Selects the reachable origin with the smallest totalDistanceKm (tie-breaker: smallest hopCount).
   */
  public findNearestOrigin(
    candidates: NearestOriginCandidate[],
    targetNodeId: string,
  ): NearestOriginResult {
    const evaluations: NearestOriginEvaluation[] = candidates.map((candidate) => ({
      id: candidate.id,
      originNodeId: candidate.originNodeId,
      result: this.dijkstra(candidate.originNodeId, targetNodeId),
    }));

    evaluations.sort((a, b) => {
      if (a.result.found !== b.result.found) return a.result.found ? -1 : 1;
      if (!a.result.found && !b.result.found) return 0;
      if (a.result.totalDistanceKm !== b.result.totalDistanceKm) {
        return a.result.totalDistanceKm - b.result.totalDistanceKm;
      }
      return a.result.hopCount - b.result.hopCount;
    });

    const selected = evaluations.find((entry) => entry.result.found) ?? null;

    return {
      found: selected !== null,
      targetNodeId,
      selected,
      evaluations,
    };
  }

  /** Compare Dijkstra, BFS, DFS, and alternative path count side-by-side. */
  public compareAlgorithms(startId: string, endId: string) {
    return {
      dijkstra: this.dijkstra(startId, endId),
      bfs: this.bfs(startId, endId),
      dfs: this.dfs(startId, endId),
      alternatives: this.countAlternativePaths(startId, endId),
    };
  }

  public getSnapshot() {
    return {
      vertexCount: this.vertices.size,
      edgeCount: this.edgeList.size,
      blockedEdgeCount: this.getEdges().filter((e) => e.isBlocked).length,
      vertices: this.getVertices(),
      edges: this.getEdges(),
      adjacencyList: this.getAdjacencyList(),
    };
  }
}
