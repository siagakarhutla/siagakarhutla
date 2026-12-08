/**
 * Pure General N-ary Tree (`RegionTree`) and Recursive Algorithms for administrative
 * hotspot aggregation, most-urgent hotspot discovery, and DFS backtracking search.
 *
 * Hierarchy (4 Administrative Levels + Monitor Nodes attached at leaf blocks):
 *   Provinsi -> Kabupaten/Kota -> Kecamatan -> Blok/Posko -> GraphNodes
 */

export type RegionLevel = 'provinsi' | 'kabupaten' | 'kecamatan' | 'blok_posko';

export interface NodeHotspotSummary {
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  activeCount: number;
  waitingCount: number;
  extinguishingCount: number;
  maxSeverity: 'rendah' | 'sedang' | 'tinggi' | null;
  maxTempC: number;
  maxSmokePpm: number;
  urgentHotspotId?: string;
}

export interface RecursiveAggregationResult {
  regionId: string;
  regionName: string;
  totalActiveHotspots: number;
  totalWaitingHotspots: number;
  totalNodes: number;
  callCount: number;
  maxDepth: number;
  trace: string[];
  executionTimeMs: number;
}

export interface UrgentHotspotResult {
  found: boolean;
  regionId: string | null;
  regionName: string | null;
  nodeId: string | null;
  nodeCode: string | null;
  nodeName: string | null;
  hotspotId: string | null;
  severity: 'rendah' | 'sedang' | 'tinggi' | null;
  tempC: number;
  smokePpm: number;
  urgencyScore: number;
  callCount: number;
  maxDepth: number;
  trace: string[];
  executionTimeMs: number;
}

export interface BacktrackingSearchResult {
  found: boolean;
  query: string;
  path: Array<{ id: string; name: string; level: string }>;
  matchedNodeId: string | null;
  callCount: number;
  maxDepth: number;
  backtrackCount: number;
  trace: string[];
  executionTimeMs: number;
}

export class RegionTreeNode {
  public id: string;
  public name: string;
  public level: RegionLevel;
  public parent: RegionTreeNode | null = null;
  public children: RegionTreeNode[] = [];
  public monitorNodes: Array<{ id: string; code: string; name: string; type: string }> = [];

  constructor(id: string, name: string, level: RegionLevel) {
    this.id = id;
    this.name = name;
    this.level = level;
  }

  public isLeaf(): boolean {
    return this.children.length === 0;
  }
}

export class RegionTree {
  public root: RegionTreeNode | null = null;

  public setRoot(node: RegionTreeNode): void {
    node.parent = null;
    this.root = node;
  }

  /** Recursively find a RegionTreeNode by its ID in O(n) time. */
  public findNode(id: string, current: RegionTreeNode | null = this.root): RegionTreeNode | null {
    if (!current) return null;
    if (current.id === id) return current;

    for (const child of current.children) {
      const found = this.findNode(id, child);
      if (found) return found;
    }
    return null;
  }

  /** Add a child region under an existing parent region (rejects duplicate IDs). */
  public addChild(parentId: string, childNode: RegionTreeNode): boolean {
    if (this.findNode(childNode.id)) return false;
    const parent = this.findNode(parentId);
    if (!parent) return false;
    childNode.parent = parent;
    parent.children.push(childNode);
    return true;
  }

  /** Update a region node name by ID in O(n) time. */
  public updateNode(id: string, name: string): boolean {
    const target = this.findNode(id);
    if (!target) return false;
    target.name = name;
    return true;
  }

  /** Attach a geospatial monitor node (posko/titik_pantau) to a region leaf. */
  public attachMonitorNode(
    regionId: string,
    monitor: { id: string; code: string; name: string; type: string },
  ): boolean {
    const region = this.findNode(regionId);
    if (!region) return false;
    if (!region.monitorNodes.some((m) => m.id === monitor.id)) {
      region.monitorNodes.push(monitor);
    }
    return true;
  }

  /** Detach a geospatial monitor node from a region leaf. */
  public detachMonitorNode(regionId: string, monitorId: string): boolean {
    const region = this.findNode(regionId);
    if (!region) return false;
    const before = region.monitorNodes.length;
    region.monitorNodes = region.monitorNodes.filter((m) => m.id !== monitorId);
    return region.monitorNodes.length < before;
  }

  /** Remove a region node and its subtree by ID. */
  public removeNode(id: string): boolean {
    if (!this.root) return false;
    if (this.root.id === id) {
      this.root = null;
      return true;
    }

    const target = this.findNode(id);
    if (!target || !target.parent) return false;

    target.parent.children = target.parent.children.filter((c) => c.id !== id);
    target.parent = null;
    return true;
  }

  /** Count leaf regions in the tree recursively. */
  public countLeaves(node: RegionTreeNode | null = this.root): number {
    if (!node) return 0;
    if (node.isLeaf()) return 1;
    let total = 0;
    for (const child of node.children) {
      total += this.countLeaves(child);
    }
    return total;
  }

  /**
   * RECURSIVE FUNCTION 1: Preorder Traversal (`collectPreorder`)
   * Visits root before recursively traversing each child subtree.
   */
  public collectPreorder(
    node: RegionTreeNode | null = this.root,
  ): { nodes: Array<{ id: string; name: string; level: RegionLevel; depth: number }>; callCount: number; maxDepth: number; executionTimeMs: number } {
    const start = performance.now();
    const nodes: Array<{ id: string; name: string; level: RegionLevel; depth: number }> = [];
    let callCount = 0;
    let maxDepth = 0;

    const traverse = (curr: RegionTreeNode | null, depth: number): void => {
      if (!curr) return; // Base case
      callCount += 1;
      if (depth > maxDepth) maxDepth = depth;
      nodes.push({ id: curr.id, name: curr.name, level: curr.level, depth });

      for (const child of curr.children) {
        traverse(child, depth + 1);
      }
    };

    traverse(node, 1);
    return {
      nodes,
      callCount,
      maxDepth,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  /**
   * RECURSIVE FUNCTION 2: Postorder Active Hotspot Aggregation (`countActiveHotspots`)
   * Base case: leaf region sums active hotspots across its attached monitor nodes.
   * Recursive case: internal region sums results returned by all child subtrees.
   */
  public countActiveHotspots(
    startNode: RegionTreeNode | null,
    summaryByNodeId: Map<string, NodeHotspotSummary>,
  ): RecursiveAggregationResult {
    const start = performance.now();
    let callCount = 0;
    let maxDepth = 0;
    const trace: string[] = [];

    const recurse = (
      curr: RegionTreeNode | null,
      depth: number,
    ): { active: number; waiting: number; nodes: number } => {
      if (!curr) return { active: 0, waiting: 0, nodes: 0 }; // Null guard base case

      callCount += 1;
      if (depth > maxDepth) maxDepth = depth;
      const indent = '  '.repeat(depth - 1);
      trace.push(`${indent}→ Masuk [${curr.level}] ${curr.name} (depth=${depth})`);

      // Count monitor nodes directly attached to this region
      let active = 0;
      let waiting = 0;
      let nodes = curr.monitorNodes.length;

      for (const monitor of curr.monitorNodes) {
        const s = summaryByNodeId.get(monitor.id);
        if (s) {
          active += s.activeCount + s.extinguishingCount;
          waiting += s.waitingCount;
        }
      }

      // Base case: leaf region
      if (curr.isLeaf()) {
        trace.push(`${indent}✓ Basis daun ${curr.name}: aktif=${active}, menunggu=${waiting}, titik=${nodes}`);
        return { active, waiting, nodes };
      }

      // Recursive case: aggregate from all children
      for (const child of curr.children) {
        const sub = recurse(child, depth + 1);
        active += sub.active;
        waiting += sub.waiting;
        nodes += sub.nodes;
      }

      trace.push(`${indent}← Agregasi ${curr.name}: totalAktif=${active}, menunggu=${waiting}, titik=${nodes}`);
      return { active, waiting, nodes };
    };

    const target = startNode ?? this.root;
    const totals = recurse(target, 1);

    return {
      regionId: target?.id ?? '',
      regionName: target?.name ?? '',
      totalActiveHotspots: totals.active,
      totalWaitingHotspots: totals.waiting,
      totalNodes: totals.nodes,
      callCount,
      maxDepth,
      trace,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  /**
   * RECURSIVE FUNCTION 3: Find Most Urgent Hotspot (`findMostUrgentRecursive`)
   * Recursively evaluates urgency score across all subtrees and bubbles up the highest priority target.
   */
  public findMostUrgentRecursive(
    startNode: RegionTreeNode | null,
    summaryByNodeId: Map<string, NodeHotspotSummary>,
  ): UrgentHotspotResult {
    const start = performance.now();
    let callCount = 0;
    let maxDepth = 0;
    const trace: string[] = [];

    const severityWeight = (sev: 'rendah' | 'sedang' | 'tinggi' | null): number => {
      if (sev === 'tinggi') return 1000;
      if (sev === 'sedang') return 500;
      if (sev === 'rendah') return 200;
      return 0;
    };

    interface Candidate {
      regionId: string;
      regionName: string;
      nodeId: string;
      nodeCode: string;
      nodeName: string;
      hotspotId: string | null;
      severity: 'rendah' | 'sedang' | 'tinggi' | null;
      tempC: number;
      smokePpm: number;
      score: number;
    }

    const recurse = (curr: RegionTreeNode | null, depth: number): Candidate | null => {
      if (!curr) return null;
      callCount += 1;
      if (depth > maxDepth) maxDepth = depth;
      const indent = '  '.repeat(depth - 1);
      trace.push(`${indent}→ Evaluasi prioritas [${curr.level}] ${curr.name}`);

      let best: Candidate | null = null;

      // Base evaluation on local monitor nodes
      for (const monitor of curr.monitorNodes) {
        const s = summaryByNodeId.get(monitor.id);
        if (s && s.activeCount + s.extinguishingCount > 0) {
          const score = severityWeight(s.maxSeverity) + s.maxTempC * 2 + s.maxSmokePpm * 0.5;
          if (!best || score > best.score) {
            best = {
              regionId: curr.id,
              regionName: curr.name,
              nodeId: monitor.id,
              nodeCode: monitor.code,
              nodeName: monitor.name,
              hotspotId: s.urgentHotspotId ?? null,
              severity: s.maxSeverity,
              tempC: s.maxTempC,
              smokePpm: s.maxSmokePpm,
              score: Number(score.toFixed(1)),
            };
          }
        }
      }

      // Recursive evaluation on children
      for (const child of curr.children) {
        const childBest = recurse(child, depth + 1);
        if (childBest && (!best || childBest.score > best.score)) {
          best = childBest;
        }
      }

      if (best) {
        trace.push(`${indent}★ Kandidat teratas di ${curr.name}: ${best.nodeCode} (skor=${best.score})`);
      }
      return best;
    };

    const best = recurse(startNode ?? this.root, 1);

    return {
      found: best !== null,
      regionId: best?.regionId ?? null,
      regionName: best?.regionName ?? null,
      nodeId: best?.nodeId ?? null,
      nodeCode: best?.nodeCode ?? null,
      nodeName: best?.nodeName ?? null,
      hotspotId: best?.hotspotId ?? null,
      severity: best?.severity ?? null,
      tempC: best?.tempC ?? 0,
      smokePpm: best?.smokePpm ?? 0,
      urgencyScore: best?.score ?? 0,
      callCount,
      maxDepth,
      trace,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  /**
   * RECURSIVE FUNCTION 4: DFS Backtracking Path Search (`searchPathRecursive`)
   * Searches for a region or monitor node matching `query` and records explicit backtracking steps.
   */
  public searchPathRecursive(
    query: string,
    startNode: RegionTreeNode | null = this.root,
  ): BacktrackingSearchResult {
    const start = performance.now();
    const normalized = query.trim().toLowerCase();
    let callCount = 0;
    let maxDepth = 0;
    let backtrackCount = 0;
    const trace: string[] = [];
    const currentPath: Array<{ id: string; name: string; level: string }> = [];
    let matchedNodeId: string | null = null;

    const dfs = (curr: RegionTreeNode | null, depth: number): boolean => {
      if (!curr || !normalized) return false;

      callCount += 1;
      if (depth > maxDepth) maxDepth = depth;
      const indent = '  '.repeat(depth - 1);

      currentPath.push({ id: curr.id, name: curr.name, level: curr.level });
      trace.push(`${indent}→ Kunjungi [${curr.level}] ${curr.name}`);

      // Check if region itself matches
      if (
        curr.id.toLowerCase().includes(normalized) ||
        curr.name.toLowerCase().includes(normalized)
      ) {
        trace.push(`${indent}✓ Cocok pada wilayah: ${curr.name}`);
        return true;
      }

      // Check attached monitor nodes
      for (const monitor of curr.monitorNodes) {
        if (
          monitor.code.toLowerCase().includes(normalized) ||
          monitor.name.toLowerCase().includes(normalized)
        ) {
          currentPath.push({ id: monitor.id, name: `${monitor.code} - ${monitor.name}`, level: 'titik_pantau' });
          matchedNodeId = monitor.id;
          trace.push(`${indent}✓ Cocok pada titik pantau: ${monitor.code} (${monitor.name})`);
          return true;
        }
      }

      // Explore children recursively
      for (const child of curr.children) {
        if (dfs(child, depth + 1)) {
          return true;
        }
      }

      // Backtrack: remove current node from path since target was not found in this subtree
      currentPath.pop();
      backtrackCount += 1;
      trace.push(`${indent}↩ Backtrack dari ${curr.name} (tidak ditemukan di cabang ini)`);
      return false;
    };

    const found = dfs(startNode, 1);

    return {
      found,
      query,
      path: found ? currentPath : [],
      matchedNodeId,
      callCount,
      maxDepth,
      backtrackCount,
      trace,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  /** Serialize the entire tree with live hotspot aggregations for the UI Tree Inspector. */
  public toJSON(summaryByNodeId: Map<string, NodeHotspotSummary>) {
    const serialize = (node: RegionTreeNode | null): Record<string, unknown> | null => {
      if (!node) return null;

      let activeHotspots = 0;
      let waitingHotspots = 0;
      const monitors = node.monitorNodes.map((m) => {
        const s = summaryByNodeId.get(m.id);
        const active = (s?.activeCount ?? 0) + (s?.extinguishingCount ?? 0);
        const waiting = s?.waitingCount ?? 0;
        activeHotspots += active;
        waitingHotspots += waiting;
        return {
          ...m,
          activeCount: active,
          waitingCount: waiting,
          maxSeverity: s?.maxSeverity ?? null,
          maxTempC: s?.maxTempC ?? 24.5,
          maxSmokePpm: s?.maxSmokePpm ?? 35,
        };
      });

      const children = node.children
        .map((c) => serialize(c))
        .filter((c): c is Record<string, unknown> => c !== null);

      for (const child of children) {
        activeHotspots += Number(child.activeHotspots ?? 0);
        waitingHotspots += Number(child.waitingHotspots ?? 0);
      }

      return {
        id: node.id,
        name: node.name,
        level: node.level,
        activeHotspots,
        waitingHotspots,
        monitorNodes: monitors,
        children,
      };
    };

    return {
      root: serialize(this.root),
      leafCount: this.countLeaves(this.root),
    };
  }
}
