/**
 * Pure Singly Linked-Node Queue (FIFO) implementation for incoming hotspot report verification.
 * Maintains `head` and `tail` pointers to guarantee true O(1) enqueue and O(1) dequeue
 * without using Array.prototype.shift() (which is O(n)).
 */

export interface QueueOperationMetrics {
  stepCount: number;
  executionTimeMs: number;
}

export interface QueuedReport {
  id: string;
  nodeId: string;
  nodeCode: string;
  nodeName: string;
  reporterId: string;
  reporterName: string;
  severity: 'rendah' | 'sedang' | 'tinggi';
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

class QueueNode<T> {
  public value: T;
  public next: QueueNode<T> | null = null;

  constructor(value: T) {
    this.value = value;
  }
}

export class ReportQueue<T extends { id: string } = QueuedReport> {
  private head: QueueNode<T> | null = null;
  private tail: QueueNode<T> | null = null;
  private _size = 0;

  // Operational metrics for Admin DS Inspector
  private totalEnqueued = 0;
  private totalDequeued = 0;
  private totalCancelled = 0;
  private operationLogs: QueueLogEntry[] = [];
  private readonly maxLogs = 50;

  private appendLog(
    operation: QueueLogEntry['operation'],
    reportId: string,
    detail: string,
    executionTimeMs: number,
  ): void {
    this.operationLogs.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      operation,
      reportId,
      detail,
      executionTimeMs,
    });
    if (this.operationLogs.length > this.maxLogs) {
      this.operationLogs.length = this.maxLogs;
    }
  }

  /** Insert a new report at the REAR of the queue in O(1) time. */
  public enqueue(item: T, silent = false): QueueOperationMetrics {
    const start = performance.now();
    const newNode = new QueueNode(item);
    let stepCount = 1;

    if (this.tail === null) {
      this.head = newNode;
      this.tail = newNode;
      stepCount += 1;
    } else {
      this.tail.next = newNode;
      this.tail = newNode;
      stepCount += 1;
    }

    this._size += 1;
    this.totalEnqueued += 1;
    const executionTimeMs = Number((performance.now() - start).toFixed(3));

    if (!silent) {
      this.appendLog('ENQUEUE', item.id, `Masuk antrean (panjang: ${this._size})`, executionTimeMs);
    }

    return { stepCount, executionTimeMs };
  }

  /** Remove and return the report at the FRONT of the queue in O(1) time. */
  public dequeue(): { item: T | null; metrics: QueueOperationMetrics } {
    const start = performance.now();
    if (this.head === null) {
      return {
        item: null,
        metrics: {
          stepCount: 1,
          executionTimeMs: Number((performance.now() - start).toFixed(3)),
        },
      };
    }

    const removed = this.head.value;
    this.head = this.head.next;
    if (this.head === null) {
      this.tail = null;
    }

    this._size -= 1;
    this.totalDequeued += 1;
    const executionTimeMs = Number((performance.now() - start).toFixed(3));
    this.appendLog('DEQUEUE', removed.id, `Diproses dari antrean terdepan (sisa: ${this._size})`, executionTimeMs);

    return {
      item: removed,
      metrics: { stepCount: 2, executionTimeMs },
    };
  }

  /** Inspect the front element without removing it in O(1) time. */
  public front(): T | null {
    return this.head ? this.head.value : null;
  }

  /** Update a queued report in place by ID without changing FIFO position in O(n) time. */
  public updateById(id: string, patch: Partial<T>): { item: T | null; metrics: QueueOperationMetrics } {
    const start = performance.now();
    let stepCount = 0;
    let curr = this.head;

    while (curr !== null) {
      stepCount += 1;
      if (curr.value.id === id) {
        curr.value = { ...curr.value, ...patch };
        return {
          item: curr.value,
          metrics: {
            stepCount,
            executionTimeMs: Number((performance.now() - start).toFixed(3)),
          },
        };
      }
      curr = curr.next;
    }

    return {
      item: null,
      metrics: {
        stepCount: Math.max(1, stepCount),
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      },
    };
  }

  /** Remove a specific report by ID (e.g., cancelled or directly processed) in O(n) time. */
  public removeById(id: string, isCancellation = true): { item: T | null; metrics: QueueOperationMetrics } {
    const start = performance.now();
    let stepCount = 0;
    let prev: QueueNode<T> | null = null;
    let curr = this.head;

    while (curr !== null) {
      stepCount += 1;
      if (curr.value.id === id) {
        if (prev === null) {
          this.head = curr.next;
        } else {
          prev.next = curr.next;
        }
        if (curr === this.tail) {
          this.tail = prev;
        }
        this._size -= 1;
        if (isCancellation) {
          this.totalCancelled += 1;
        } else {
          this.totalDequeued += 1;
        }
        const executionTimeMs = Number((performance.now() - start).toFixed(3));
        this.appendLog(
          isCancellation ? 'CANCEL' : 'DEQUEUE',
          id,
          isCancellation ? 'Laporan dibatalkan dari antrean' : 'Laporan diproses langsung',
          executionTimeMs,
        );
        return { item: curr.value, metrics: { stepCount, executionTimeMs } };
      }
      prev = curr;
      curr = curr.next;
    }

    return {
      item: null,
      metrics: {
        stepCount: Math.max(1, stepCount),
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      },
    };
  }

  public size(): number {
    return this._size;
  }

  public isEmpty(): boolean {
    return this._size === 0;
  }

  /** Clear queue pointers; optionally reset cumulative metrics. */
  public clear(resetMetrics = false): void {
    const start = performance.now();
    this.head = null;
    this.tail = null;
    this._size = 0;
    if (resetMetrics) {
      this.totalEnqueued = 0;
      this.totalDequeued = 0;
      this.totalCancelled = 0;
      this.operationLogs = [];
    } else {
      const executionTimeMs = Number((performance.now() - start).toFixed(3));
      this.appendLog('CLEAR', '-', 'Antrean dikosongkan', executionTimeMs);
    }
  }

  /** Serialize queue from FRONT to REAR in O(n) time. */
  public toArray(): T[] {
    const items: T[] = [];
    let current = this.head;
    while (current !== null) {
      items.push(current.value);
      current = current.next;
    }
    return items;
  }

  public getMetrics() {
    return {
      currentLength: this._size,
      totalEnqueued: this.totalEnqueued,
      totalDequeued: this.totalDequeued,
      totalCancelled: this.totalCancelled,
    };
  }

  public getLogs(): QueueLogEntry[] {
    return [...this.operationLogs];
  }

  public getSnapshot() {
    return {
      front: this.front(),
      items: this.toArray(),
      metrics: this.getMetrics(),
      logs: this.getLogs(),
    };
  }
}
