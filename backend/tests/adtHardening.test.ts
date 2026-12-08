import { describe, expect, it } from 'vitest';
import { CircularHotspotLinkedList, ActiveHotspotNodeData } from '../src/data-structures/LinkedList.js';
import { ActivityUndoStack, ActivitySnapshot } from '../src/data-structures/Stack.js';
import { ReportQueue, QueuedReport } from '../src/data-structures/Queue.js';
import { RegionTree, RegionTreeNode } from '../src/data-structures/RegionTree.js';
import { MinPriorityQueue } from '../src/data-structures/MinPriorityQueue.js';
import { runDataStructureBenchmarks } from '../src/services/benchmarkService.js';

function makeHotspot(id: string, code: string): ActiveHotspotNodeData {
  return {
    id,
    nodeId: `NODE-${code}`,
    nodeCode: code,
    nodeName: `Pos ${code}`,
    regionId: 'BLK-LWG',
    latitude: -7.78,
    longitude: 112.61,
    severity: 'tinggi',
    status: 'aktif',
    tempC: 54,
    smokePpm: 380,
    humidityPct: 24,
    soilMoisturePct: 19,
    assignedResponderId: null,
    assignedResponderName: null,
    lastCheckedAt: '2026-12-08T00:00:00.000Z',
  };
}

function makeAction(id: string): ActivitySnapshot {
  return {
    id,
    hotspotId: `hs-${id}`,
    nodeId: 'NODE-1',
    nodeCode: 'LWG-03',
    nodeName: 'Sabana',
    actorId: 'admin-1',
    actorName: 'Admin',
    actionType: 'STATUS_CHANGE',
    prevStatus: 'menunggu',
    newStatus: 'aktif',
    timestamp: '2026-12-08T00:00:00.000Z',
  };
}

function makeReport(id: string): QueuedReport {
  return {
    id,
    nodeId: 'NODE-1',
    nodeCode: 'LWG-03',
    nodeName: 'Sabana',
    reporterId: 'rep-1',
    reporterName: 'Reporter',
    severity: 'sedang',
    tempC: 42,
    smokePpm: 210,
    humidityPct: 35,
    soilMoisturePct: 30,
    description: `Initial report ${id}`,
    createdAt: '2026-12-08T00:00:00.000Z',
  };
}

describe('Hardened ADT Invariants & Edge Cases', () => {
  it('CircularHotspotLinkedList updates duplicate IDs in strict O(1) (stepCount = 1)', () => {
    const list = new CircularHotspotLinkedList();
    for (let i = 0; i < 15; i += 1) {
      list.insert(makeHotspot(`hs-${i}`, `N-${i}`));
    }
    const updateMetrics = list.insert({ ...makeHotspot('hs-12', 'N-12'), tempC: 71 });
    expect(updateMetrics.stepCount).toBe(1);
    expect(list.size()).toBe(15);
    expect(list.findById('hs-12')?.tempC).toBe(71);
  });

  it('CircularHotspotLinkedList preserves circularity when deleting head, tail, currentPatrol, and single node', () => {
    const list = new CircularHotspotLinkedList();
    list.insert(makeHotspot('A', 'A'));
    list.insert(makeHotspot('B', 'B'));
    list.insert(makeHotspot('C', 'C'));

    // currentPatrol starts at head (A); deleting head should advance currentPatrol to B
    list.delete('A');
    expect(list.size()).toBe(2);
    expect(list.getCurrentPatrol()?.id).toBe('B');

    // Deleting tail (C) leaves single node B
    list.delete('C');
    expect(list.size()).toBe(1);
    expect(list.nextPatrol().current?.id).toBe('B');
    expect(list.prevPatrol().current?.id).toBe('B');

    // Deleting last remaining node resets list cleanly
    list.delete('B');
    expect(list.isEmpty()).toBe(true);
    expect(list.getCurrentPatrol()).toBeNull();
  });

  it('ActivityUndoStack evicts oldest entry in O(1) when capacity is exceeded', () => {
    const stack = new ActivityUndoStack(3);
    stack.push(makeAction('1'));
    stack.push(makeAction('2'));
    stack.push(makeAction('3'));
    const metrics = stack.push(makeAction('4'));

    expect(stack.size()).toBe(3);
    expect(metrics.stepCount).toBeLessThanOrEqual(3);
    expect(stack.toArray().map((a) => a.id)).toEqual(['4', '3', '2']);
  });

  it('ReportQueue supports in-place updateById preserving FIFO order and removeById at head/middle/tail', () => {
    const queue = new ReportQueue();
    queue.enqueue(makeReport('R1'), true);
    queue.enqueue(makeReport('R2'), true);
    queue.enqueue(makeReport('R3'), true);

    const updated = queue.updateById('R2', { severity: 'tinggi', description: 'Updated R2' });
    expect(updated.item?.severity).toBe('tinggi');
    expect(queue.toArray().map((r) => r.id)).toEqual(['R1', 'R2', 'R3']);

    // Remove middle, then tail, then head
    expect(queue.removeById('R2').item?.id).toBe('R2');
    expect(queue.removeById('R3').item?.id).toBe('R3');
    expect(queue.removeById('R1').item?.id).toBe('R1');
    expect(queue.isEmpty()).toBe(true);
    expect(queue.front()).toBeNull();
  });

  it('RegionTree rejects duplicate child IDs and supports updateNode & detachMonitorNode', () => {
    const tree = new RegionTree();
    tree.setRoot(new RegionTreeNode('REG-ROOT', 'Jawa Timur', 'provinsi'));
    expect(tree.addChild('REG-ROOT', new RegionTreeNode('BLK-1', 'Blok Awal', 'blok_posko'))).toBe(true);
    expect(tree.addChild('REG-ROOT', new RegionTreeNode('BLK-1', 'Duplikat', 'blok_posko'))).toBe(false);

    expect(tree.updateNode('BLK-1', 'Blok Baru')).toBe(true);
    expect(tree.findNode('BLK-1')?.name).toBe('Blok Baru');

    tree.attachMonitorNode('BLK-1', { id: 'M-1', code: 'M-1', name: 'Pos Uji', type: 'titik_pantau' });
    expect(tree.detachMonitorNode('BLK-1', 'M-1')).toBe(true);
    expect(tree.findNode('BLK-1')?.monitorNodes).toHaveLength(0);

    const preorder = tree.collectPreorder();
    expect(preorder.nodes.map((n) => n.id)).toEqual(['REG-ROOT', 'BLK-1']);
  });

  it('MinPriorityQueue peek inspects minimum priority element without removing it', () => {
    const pq = new MinPriorityQueue<string>();
    expect(pq.peek()).toBeNull();
    pq.enqueue('far', 12.5);
    pq.enqueue('near', 2.4);
    expect(pq.peek()).toEqual({ value: 'near', priority: 2.4 });
    expect(pq.size()).toBe(2);
  });

  it('runDataStructureBenchmarks measures all 6 ADTs across requested dataset tiers', () => {
    const report = runDataStructureBenchmarks([20, 40]);
    expect(report.tiers).toHaveLength(2);
    expect(report.tiers[0].datasetSize).toBe(20);
    expect(report.tiers[1].datasetSize).toBe(40);
    expect(report.summary.length).toBeGreaterThanOrEqual(6);
    for (const tier of report.tiers) {
      expect(tier.stackMs).toBeGreaterThanOrEqual(0);
      expect(tier.queueMs).toBeGreaterThanOrEqual(0);
      expect(tier.linkedListMs).toBeGreaterThanOrEqual(0);
      expect(tier.treeMs).toBeGreaterThanOrEqual(0);
      expect(tier.recursiveMs).toBeGreaterThanOrEqual(0);
      expect(tier.graphDijkstraMs).toBeGreaterThanOrEqual(0);
    }
  });
});
