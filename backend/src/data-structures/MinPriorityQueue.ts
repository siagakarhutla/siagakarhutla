/**
 * Pure Binary Min-Heap Priority Queue (`MinPriorityQueue`) used by Dijkstra's
 * shortest-path algorithm to achieve O((V + E) log V) time complexity.
 */

export interface HeapEntry<T> {
  value: T;
  priority: number;
}

export class MinPriorityQueue<T> {
  private heap: HeapEntry<T>[] = [];
  public operationSteps = 0;

  public size(): number {
    return this.heap.length;
  }

  public isEmpty(): boolean {
    return this.heap.length === 0;
  }

  public peek(): HeapEntry<T> | null {
    return this.heap.length > 0 ? this.heap[0] : null;
  }

  /** Insert an element with priority into the min-heap in O(log n) time. */
  public enqueue(value: T, priority: number): void {
    this.heap.push({ value, priority });
    this.operationSteps += 1;
    this.bubbleUp(this.heap.length - 1);
  }

  /** Extract and return the minimum-priority element in O(log n) time. */
  public dequeue(): HeapEntry<T> | null {
    if (this.heap.length === 0) return null;
    if (this.heap.length === 1) {
      this.operationSteps += 1;
      return this.heap.pop() ?? null;
    }

    const min = this.heap[0];
    const last = this.heap.pop()!;
    this.heap[0] = last;
    this.operationSteps += 1;
    this.bubbleDown(0);
    return min;
  }

  private bubbleUp(index: number): void {
    let idx = index;
    while (idx > 0) {
      const parentIdx = Math.floor((idx - 1) / 2);
      this.operationSteps += 1;
      if (this.heap[idx].priority >= this.heap[parentIdx].priority) {
        break;
      }
      this.swap(idx, parentIdx);
      idx = parentIdx;
    }
  }

  private bubbleDown(index: number): void {
    let idx = index;
    const length = this.heap.length;

    while (true) {
      const leftIdx = 2 * idx + 1;
      const rightIdx = 2 * idx + 2;
      let smallestIdx = idx;

      if (leftIdx < length) {
        this.operationSteps += 1;
        if (this.heap[leftIdx].priority < this.heap[smallestIdx].priority) {
          smallestIdx = leftIdx;
        }
      }

      if (rightIdx < length) {
        this.operationSteps += 1;
        if (this.heap[rightIdx].priority < this.heap[smallestIdx].priority) {
          smallestIdx = rightIdx;
        }
      }

      if (smallestIdx === idx) break;

      this.swap(idx, smallestIdx);
      idx = smallestIdx;
    }
  }

  private swap(i: number, j: number): void {
    const temp = this.heap[i];
    this.heap[i] = this.heap[j];
    this.heap[j] = temp;
  }
}
