/**
 * Pure Linked-Node Stack (LIFO) implementation for Admin/TRC Undo & Redo history.
 * Uses explicit node pointers (`top`) rather than wrapping JS Array methods.
 * Time Complexity: O(1) for push, pop, peek, isEmpty, and size.
 */

export interface OperationMetrics {
  stepCount: number;
  executionTimeMs: number;
}

export interface ActivitySnapshot {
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

class StackNode<T> {
  public value: T;
  public next: StackNode<T> | null = null;
  public prev: StackNode<T> | null = null;

  constructor(value: T) {
    this.value = value;
  }
}

export class LinkedStack<T> {
  private top: StackNode<T> | null = null;
  private bottom: StackNode<T> | null = null;
  private _size = 0;

  /** Push an element onto the top of the stack in strict O(1) time. */
  public push(value: T): number {
    const newNode = new StackNode(value);
    newNode.next = this.top;
    if (this.top) {
      this.top.prev = newNode;
    } else {
      this.bottom = newNode;
    }
    this.top = newNode;
    this._size += 1;
    return 1; // 1 pointer reassignment step
  }

  /** Remove and return the top element of the stack in strict O(1) time. */
  public pop(): { value: T | null; steps: number } {
    if (!this.top) {
      return { value: null, steps: 1 };
    }
    const popped = this.top.value;
    this.top = this.top.next;
    if (this.top) {
      this.top.prev = null;
    } else {
      this.bottom = null;
    }
    this._size -= 1;
    return { value: popped, steps: 1 };
  }

  /** Evict the oldest element from the bottom of the stack in strict O(1) time. */
  public dropBottom(): T | null {
    if (!this.bottom) return null;
    const evicted = this.bottom.value;
    this.bottom = this.bottom.prev;
    if (this.bottom) {
      this.bottom.next = null;
    } else {
      this.top = null;
    }
    this._size -= 1;
    return evicted;
  }

  /** Inspect the top element without removing it in O(1) time. */
  public peek(): T | null {
    return this.top ? this.top.value : null;
  }

  public isEmpty(): boolean {
    return this._size === 0;
  }

  public size(): number {
    return this._size;
  }

  /** Clear all nodes from the stack in O(1) time. */
  public clear(): void {
    this.top = null;
    this.bottom = null;
    this._size = 0;
  }

  /** Serialize stack from TOP to BOTTOM in O(n) time for inspection UI. */
  public toArray(): T[] {
    const result: T[] = [];
    let current = this.top;
    while (current !== null) {
      result.push(current.value);
      current = current.next;
    }
    return result;
  }
}

/**
 * Dual-Stack Undo/Redo Manager (`undoStack` + `redoStack`) for Admin & TRC actions.
 */
export class ActivityUndoStack {
  private undoStack = new LinkedStack<ActivitySnapshot>();
  private redoStack = new LinkedStack<ActivitySnapshot>();
  private readonly maxCapacity: number;

  constructor(maxCapacity = 100) {
    this.maxCapacity = maxCapacity;
  }

  /** Record a new action on the undo stack and clear redo history. */
  public push(action: ActivitySnapshot, clearRedo = true): OperationMetrics {
    const start = performance.now();
    let stepCount = this.undoStack.push(action);

    if (clearRedo && !this.redoStack.isEmpty()) {
      this.redoStack.clear();
      stepCount += 1;
    }

    // Trim oldest entry in O(1) via bottom pointer if capacity exceeded
    while (this.undoStack.size() > this.maxCapacity) {
      this.undoStack.dropBottom();
      stepCount += 1;
    }

    return {
      stepCount,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  /** Pop the latest action from undoStack and push it onto redoStack (LIFO). */
  public pop(): { action: ActivitySnapshot | null; metrics: OperationMetrics } {
    const start = performance.now();
    const { value, steps } = this.undoStack.pop();
    let stepCount = steps;

    if (value) {
      stepCount += this.redoStack.push(value);
    }

    return {
      action: value,
      metrics: {
        stepCount,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      },
    };
  }

  /** Re-apply the most recently undone action from redoStack back to undoStack. */
  public redo(): { action: ActivitySnapshot | null; metrics: OperationMetrics } {
    const start = performance.now();
    const { value, steps } = this.redoStack.pop();
    let stepCount = steps;

    if (value) {
      stepCount += this.undoStack.push(value);
    }

    return {
      action: value,
      metrics: {
        stepCount,
        executionTimeMs: Number((performance.now() - start).toFixed(3)),
      },
    };
  }

  public peek(): ActivitySnapshot | null {
    return this.undoStack.peek();
  }

  public peekRedo(): ActivitySnapshot | null {
    return this.redoStack.peek();
  }

  public isEmpty(): boolean {
    return this.undoStack.isEmpty();
  }

  public canRedo(): boolean {
    return !this.redoStack.isEmpty();
  }

  public size(): number {
    return this.undoStack.size();
  }

  public redoSize(): number {
    return this.redoStack.size();
  }

  /** Clear only the redo stack (used after deterministic startup replay). */
  public clearRedo(): void {
    this.redoStack.clear();
  }

  public clear(): OperationMetrics {
    const start = performance.now();
    this.undoStack.clear();
    this.redoStack.clear();
    return {
      stepCount: 2,
      executionTimeMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  public toArray(): ActivitySnapshot[] {
    return this.undoStack.toArray();
  }

  public toRedoArray(): ActivitySnapshot[] {
    return this.redoStack.toArray();
  }

  public getSnapshot() {
    return {
      size: this.size(),
      redoSize: this.redoSize(),
      top: this.peek(),
      redoTop: this.peekRedo(),
      items: this.toArray(),
      redoItems: this.toRedoArray(),
    };
  }
}
