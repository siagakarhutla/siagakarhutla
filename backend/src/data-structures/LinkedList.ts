/**
 * Pure Doubly Circular Linked List implementation for dynamic active hotspots
 * and bidirectional cyclic TRC patrol rotation (`nextPatrol` / `prevPatrol`).
 *
 * Invariants (when size > 0):
 *  - tail.next === head
 *  - head.prev === tail
 *  - currentPatrol points to a valid node in the circular chain
 */

export interface LinkedListMetrics {
  stepCount: number;
  executionTimeMs: number;
}

export interface ActiveHotspotNodeData {
  id: string;
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  regionId: string;
  latitude: number;
  longitude: number;
  severity: 'rendah' | 'sedang' | 'tinggi';
  status: 'aktif' | 'dipadamkan';
  tempC: number;
  smokePpm: number;
  humidityPct: number;
  soilMoisturePct: number;
  assignedResponderId: string | null;
  assignedResponderName: string | null;
  lastCheckedAt: string;
}

class DoublyCircularNode {
  public data: ActiveHotspotNodeData;
  public prev: DoublyCircularNode;
  public next: DoublyCircularNode;

  constructor(data: ActiveHotspotNodeData) {
    this.data = data;
    this.prev = this;
    this.next = this;
  }
}

export class CircularHotspotLinkedList {
  private head: DoublyCircularNode | null = null;
  private tail: DoublyCircularNode | null = null;
  private currentPatrol: DoublyCircularNode | null = null;
  private nodeIndex = new Map<string, DoublyCircularNode>();
  private _size = 0;

  /** Insert a new active hotspot at the tail of the circular list in strict O(1) time. */
  public insert(data: ActiveHotspotNodeData): LinkedListMetrics {
    const start = performance.now();

    // Prevent duplicate hotspot IDs in O(1) via direct node reference map
    const existingNode = this.nodeIndex.get(data.id);
    if (existingNode) {
      existingNode.data = { ...existingNode.data, ...data };
      return {
        stepCount: 1,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      };
    }

    const newNode = new DoublyCircularNode(data);
    if (this.head === null || this.tail === null) {
      newNode.next = newNode;
      newNode.prev = newNode;
      this.head = newNode;
      this.tail = newNode;
      this.currentPatrol = newNode;
    } else {
      newNode.prev = this.tail;
      newNode.next = this.head;
      this.tail.next = newNode;
      this.head.prev = newNode;
      this.tail = newNode;
    }

    this.nodeIndex.set(data.id, newNode);
    this._size += 1;
    return {
      stepCount: 1,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  /** Update an existing active hotspot node by ID in O(n) time. */
  public update(
    id: string,
    patch: Partial<ActiveHotspotNodeData>,
  ): { updated: ActiveHotspotNodeData | null; metrics: LinkedListMetrics } {
    const start = performance.now();
    const { node, steps } = this.findNodeById(id);
    if (!node) {
      return {
        updated: null,
        metrics: {
          stepCount: Math.max(1, steps),
          executionTimeMs: Number((performance.now() - start).toFixed(3)),
        },
      };
    }

    node.data = { ...node.data, ...patch };
    return {
      updated: { ...node.data },
      metrics: {
        stepCount: steps,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      },
    };
  }

  /** Delete an active hotspot (e.g., extinguished) by ID in O(n) time while preserving circularity. */
  public delete(id: string): { deleted: ActiveHotspotNodeData | null; metrics: LinkedListMetrics } {
    const start = performance.now();
    const { node, steps } = this.findNodeById(id);
    if (!node) {
      return {
        deleted: null,
        metrics: {
          stepCount: Math.max(1, steps),
          executionTimeMs: Number((performance.now() - start).toFixed(3)),
        },
      };
    }

    const removedData = node.data;

    if (this._size === 1) {
      this.head = null;
      this.tail = null;
      this.currentPatrol = null;
    } else {
      node.prev.next = node.next;
      node.next.prev = node.prev;

      if (node === this.head) {
        this.head = node.next;
      }
      if (node === this.tail) {
        this.tail = node.prev;
      }
      if (node === this.currentPatrol) {
        this.currentPatrol = node.next;
      }
    }

    this.nodeIndex.delete(id);
    this._size -= 1;
    return {
      deleted: removedData,
      metrics: {
        stepCount: steps + 1,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      },
    };
  }

  /** Advance patrol cursor clockwise (`currentPatrol = currentPatrol.next`) in O(1) time. */
  public nextPatrol(): { current: ActiveHotspotNodeData | null; metrics: LinkedListMetrics } {
    const start = performance.now();
    if (!this.currentPatrol) {
      return {
        current: null,
        metrics: {
          stepCount: 1,
          executionTimeMs: Number((performance.now() - start).toFixed(3)),
        },
      };
    }

    this.currentPatrol = this.currentPatrol.next;
    this.currentPatrol.data.lastCheckedAt = new Date().toISOString();

    return {
      current: { ...this.currentPatrol.data },
      metrics: {
        stepCount: 1,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      },
    };
  }

  /** Move patrol cursor counter-clockwise (`currentPatrol = currentPatrol.prev`) in O(1) time. */
  public prevPatrol(): { current: ActiveHotspotNodeData | null; metrics: LinkedListMetrics } {
    const start = performance.now();
    if (!this.currentPatrol) {
      return {
        current: null,
        metrics: {
          stepCount: 1,
          executionTimeMs: Number((performance.now() - start).toFixed(3)),
        },
      };
    }

    this.currentPatrol = this.currentPatrol.prev;
    this.currentPatrol.data.lastCheckedAt = new Date().toISOString();

    return {
      current: { ...this.currentPatrol.data },
      metrics: {
        stepCount: 1,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      },
    };
  }

  public getCurrentPatrol(): ActiveHotspotNodeData | null {
    return this.currentPatrol ? { ...this.currentPatrol.data } : null;
  }

  public findById(id: string): ActiveHotspotNodeData | null {
    const { node } = this.findNodeById(id);
    return node ? { ...node.data } : null;
  }

  /** Traverse the circular list exactly once starting from HEAD in O(n) time. */
  public traverse(): Array<ActiveHotspotNodeData & { isCurrentPatrol: boolean; isHead: boolean; isTail: boolean }> {
    const result: Array<ActiveHotspotNodeData & { isCurrentPatrol: boolean; isHead: boolean; isTail: boolean }> = [];
    if (!this.head) return result;

    let current = this.head;
    for (let i = 0; i < this._size; i += 1) {
      result.push({
        ...current.data,
        isCurrentPatrol: current === this.currentPatrol,
        isHead: current === this.head,
        isTail: current === this.tail,
      });
      current = current.next;
    }
    return result;
  }

  public size(): number {
    return this._size;
  }

  public isEmpty(): boolean {
    return this._size === 0;
  }

  public clear(): void {
    this.head = null;
    this.tail = null;
    this.currentPatrol = null;
    this.nodeIndex.clear();
    this._size = 0;
  }

  public getSnapshot() {
    return {
      size: this._size,
      headId: this.head?.data.id ?? null,
      tailId: this.tail?.data.id ?? null,
      currentPatrol: this.getCurrentPatrol(),
      nodes: this.traverse(),
    };
  }

  private findNodeById(id: string): { node: DoublyCircularNode | null; steps: number } {
    if (!this.head) return { node: null, steps: 0 };

    let current = this.head;
    let steps = 0;
    for (let i = 0; i < this._size; i += 1) {
      steps += 1;
      if (current.data.id === id) {
        return { node: current, steps };
      }
      current = current.next;
    }
    return { node: null, steps };
  }
}
