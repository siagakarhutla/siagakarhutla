import { describe, it, expect } from 'vitest';
import { RegionTree, RegionTreeNode, NodeHotspotSummary } from '../src/data-structures/RegionTree.js';

function buildSampleTree(): { tree: RegionTree; summaries: Map<string, NodeHotspotSummary> } {
  const tree = new RegionTree();
  tree.setRoot(new RegionTreeNode('REG-JATIM', 'Jawa Timur', 'provinsi'));

  tree.addChild('REG-JATIM', new RegionTreeNode('REG-MLG', 'Kabupaten Malang', 'kabupaten'));
  tree.addChild('REG-JATIM', new RegionTreeNode('REG-PSR', 'Kabupaten Pasuruan', 'kabupaten'));

  tree.addChild('REG-MLG', new RegionTreeNode('REG-LWG', 'Kecamatan Lawang', 'kecamatan'));
  tree.addChild('REG-PSR', new RegionTreeNode('REG-PRG', 'Kecamatan Prigen', 'kecamatan'));

  tree.addChild('REG-LWG', new RegionTreeNode('BLK-LWG', 'Blok Jalur Lawang (Wonorejo)', 'blok_posko'));
  tree.addChild('REG-PRG', new RegionTreeNode('BLK-PNC', 'Blok Punggung Arjuno–Welirang', 'blok_posko'));

  tree.attachMonitorNode('BLK-LWG', { id: 'LWG-03', code: 'LWG-03', name: 'Sabana', type: 'titik_pantau' });
  tree.attachMonitorNode('BLK-PNC', { id: 'PNC-ARJ', code: 'PNC-ARJ', name: 'Puncak Arjuno', type: 'persimpangan' });

  const summaries = new Map<string, NodeHotspotSummary>();
  summaries.set('LWG-03', {
    nodeId: 'LWG-03',
    nodeCode: 'LWG-03',
    nodeName: 'Sabana',
    activeCount: 2,
    waitingCount: 1,
    extinguishingCount: 0,
    maxSeverity: 'tinggi',
    maxTempC: 59.5,
    maxSmokePpm: 440,
    urgentHotspotId: 'hs-sabana',
  });
  summaries.set('PNC-ARJ', {
    nodeId: 'PNC-ARJ',
    nodeCode: 'PNC-ARJ',
    nodeName: 'Puncak Arjuno',
    activeCount: 1,
    waitingCount: 0,
    extinguishingCount: 1,
    maxSeverity: 'sedang',
    maxTempC: 44.0,
    maxSmokePpm: 250,
    urgentHotspotId: 'hs-arjuno',
  });

  return { tree, summaries };
}

describe('RegionTree (N-ary Tree) & Recursive Algorithms', () => {
  it('recursively aggregates active hotspots from leaf blocks to province root', () => {
    const { tree, summaries } = buildSampleTree();
    const agg = tree.countActiveHotspots(tree.root, summaries);

    expect(agg.totalActiveHotspots).toBe(4); // 2 active at LWG-03 + (1 active + 1 extinguishing) at PNC-ARJ
    expect(agg.totalWaitingHotspots).toBe(1);
    expect(agg.maxDepth).toBe(4);
    expect(agg.callCount).toBe(7); // 7 region nodes
    expect(agg.trace.length).toBeGreaterThan(0);
  });

  it('finds the most urgent hotspot recursively across subtrees', () => {
    const { tree, summaries } = buildSampleTree();
    const urgent = tree.findMostUrgentRecursive(tree.root, summaries);

    expect(urgent.found).toBe(true);
    expect(urgent.nodeCode).toBe('LWG-03');
    expect(urgent.severity).toBe('tinggi');
    expect(urgent.callCount).toBe(7);
  });

  it('traces root-to-target path with DFS backtracking', () => {
    const { tree } = buildSampleTree();
    const search = tree.searchPathRecursive('Puncak Arjuno');

    expect(search.found).toBe(true);
    expect(search.matchedNodeId).toBe('PNC-ARJ');
    expect(search.path.map((p) => p.id)).toEqual([
      'REG-JATIM',
      'REG-PSR',
      'REG-PRG',
      'BLK-PNC',
      'PNC-ARJ',
    ]);
    // Backtracked out of Malang branch before finding Pasuruan branch
    expect(search.backtrackCount).toBeGreaterThan(0);
  });

  it('supports adding and removing child region nodes', () => {
    const { tree } = buildSampleTree();
    const added = tree.addChild('REG-PRG', new RegionTreeNode('BLK-TRT', 'Blok Jalur Tretes', 'blok_posko'));
    expect(added).toBe(true);
    expect(tree.findNode('BLK-TRT')?.name).toBe('Blok Jalur Tretes');

    const removed = tree.removeNode('BLK-TRT');
    expect(removed).toBe(true);
    expect(tree.findNode('BLK-TRT')).toBeNull();
  });
});
