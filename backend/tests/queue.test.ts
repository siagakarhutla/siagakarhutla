import { describe, it, expect } from 'vitest';
import { ReportQueue, QueuedReport } from '../src/data-structures/Queue.js';

function makeReport(index: number): QueuedReport {
  return {
    id: `rep-${index}`,
    nodeId: `TMB-0${index}`,
    nodeCode: `TMB-0${index}`,
    nodeName: `Pos Tambaksari ${index}`,
    reporterId: 'user-rep',
    reporterName: 'Warga',
    severity: 'sedang',
    tempC: 40 + index,
    smokePpm: 200 + index * 10,
    humidityPct: 35,
    soilMoisturePct: 30,
    description: `Smoke report #${index}`,
    createdAt: new Date().toISOString(),
  };
}

describe('ReportQueue (Pure Linked-Node FIFO Queue O(1))', () => {
  it('enqueues 3 reports and dequeues them in strict FIFO order', () => {
    const queue = new ReportQueue();
    expect(queue.isEmpty()).toBe(true);

    queue.enqueue(makeReport(1));
    queue.enqueue(makeReport(2));
    queue.enqueue(makeReport(3));

    expect(queue.size()).toBe(3);
    expect(queue.front()?.id).toBe('rep-1');

    const first = queue.dequeue();
    expect(first.item?.id).toBe('rep-1');
    expect(first.metrics.stepCount).toBe(2);

    const second = queue.dequeue();
    expect(second.item?.id).toBe('rep-2');

    const third = queue.dequeue();
    expect(third.item?.id).toBe('rep-3');

    expect(queue.isEmpty()).toBe(true);
    expect(queue.dequeue().item).toBeNull();
  });

  it('tracks cumulative operational metrics and real-time logs', () => {
    const queue = new ReportQueue();
    queue.enqueue(makeReport(1));
    queue.enqueue(makeReport(2));
    queue.enqueue(makeReport(3));
    queue.dequeue();
    queue.removeById('rep-3', true);

    const metrics = queue.getMetrics();
    expect(metrics.currentLength).toBe(1);
    expect(metrics.totalEnqueued).toBe(3);
    expect(metrics.totalDequeued).toBe(1);
    expect(metrics.totalCancelled).toBe(1);

    const logs = queue.getLogs();
    expect(logs.length).toBe(5);
    expect(logs[0].operation).toBe('CANCEL');
  });
});
