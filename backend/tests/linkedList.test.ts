import { describe, it, expect } from 'vitest';
import { CircularHotspotLinkedList, ActiveHotspotNodeData } from '../src/data-structures/LinkedList.js';

function makeHotspot(id: string, code: string): ActiveHotspotNodeData {
  return {
    id,
    nodeId: code,
    nodeCode: code,
    nodeName: `Point ${code}`,
    regionId: 'BLK-LWG',
    latitude: -7.78,
    longitude: 112.61,
    severity: 'sedang',
    status: 'aktif',
    tempC: 45,
    smokePpm: 250,
    humidityPct: 30,
    soilMoisturePct: 26,
    assignedResponderId: null,
    assignedResponderName: null,
    lastCheckedAt: new Date().toISOString(),
  };
}

describe('CircularHotspotLinkedList (Doubly Circular Linked List + Patrol Cursor)', () => {
  it('cycles forward and backward seamlessly around the circular chain', () => {
    const list = new CircularHotspotLinkedList();
    list.insert(makeHotspot('h1', 'LWG-03'));
    list.insert(makeHotspot('h2', 'PNC-ARJ'));
    list.insert(makeHotspot('h3', 'TMB-06'));

    expect(list.size()).toBe(3);
    expect(list.getCurrentPatrol()?.id).toBe('h1');

    // Forward full cycle
    expect(list.nextPatrol().current?.id).toBe('h2');
    expect(list.nextPatrol().current?.id).toBe('h3');
    expect(list.nextPatrol().current?.id).toBe('h1'); // Wraps back to HEAD

    // Reverse full cycle
    expect(list.prevPatrol().current?.id).toBe('h3'); // Wraps back to TAIL
    expect(list.prevPatrol().current?.id).toBe('h2');
  });

  it('supports update and safe deletion of head, tail, and active patrol cursor', () => {
    const list = new CircularHotspotLinkedList();
    list.insert(makeHotspot('h1', 'LWG-03'));
    list.insert(makeHotspot('h2', 'PNC-ARJ'));
    list.insert(makeHotspot('h3', 'TMB-06'));

    const { updated } = list.update('h2', { severity: 'tinggi', tempC: 61.5 });
    expect(updated?.severity).toBe('tinggi');
    expect(updated?.tempC).toBe(61.5);

    // Delete currentPatrol (h1 = HEAD) -> cursor moves to h2
    const del1 = list.delete('h1');
    expect(del1.deleted?.id).toBe('h1');
    expect(list.size()).toBe(2);
    expect(list.getCurrentPatrol()?.id).toBe('h2');

    // Verify remaining circularity between h2 and h3
    expect(list.nextPatrol().current?.id).toBe('h3');
    expect(list.nextPatrol().current?.id).toBe('h2');

    list.delete('h3');
    list.delete('h2');
    expect(list.isEmpty()).toBe(true);
    expect(list.getCurrentPatrol()).toBeNull();
  });
});
