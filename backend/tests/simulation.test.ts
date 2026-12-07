import { describe, expect, it } from 'vitest';
import { GraphVertex } from '../src/data-structures/RouteGraph.js';
import { selectSimulationTickPlan, SimulationNodeCandidate } from '../src/services/simulationTickHelper.js';

function makeVertex(id: string, type: GraphVertex['type'] = 'titik_pantau'): GraphVertex {
  return {
    id,
    code: id,
    name: `Node ${id}`,
    type,
    regionId: 'BLK-LWG',
    latitude: -7.78,
    longitude: 112.61,
  };
}

function sequenceRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx += 1;
    return val;
  };
}

describe('selectSimulationTickPlan', () => {
  it('excludes posko vertices and nodes currently being extinguished by TRC', () => {
    const candidates: SimulationNodeCandidate[] = [
      { vertex: makeVertex('LWG-00', 'posko'), isActive: false, isExtinguishing: false },
      { vertex: makeVertex('LWG-01', 'titik_pantau'), isActive: true, isExtinguishing: true },
      { vertex: makeVertex('LWG-02', 'titik_pantau'), isActive: false, isExtinguishing: false },
    ];

    const plan = selectSimulationTickPlan(candidates, sequenceRng([0.1, 0.2, 0.5]));
    expect(plan).not.toBeNull();
    expect(plan!.targetNode.id).toBe('LWG-02');
    expect(plan!.transition).toBe('anomaly');
  });

  it('returns null when all non-posko nodes are currently being extinguished', () => {
    const candidates: SimulationNodeCandidate[] = [
      { vertex: makeVertex('TRT-00', 'posko'), isActive: false, isExtinguishing: false },
      { vertex: makeVertex('LWG-03', 'titik_pantau'), isActive: true, isExtinguishing: true },
    ];

    expect(selectSimulationTickPlan(candidates)).toBeNull();
  });

  it('always triggers an anomaly when all eligible nodes are safe (no-op free)', () => {
    const candidates: SimulationNodeCandidate[] = [
      { vertex: makeVertex('LWG-03'), isActive: false, isExtinguishing: false },
      { vertex: makeVertex('LWG-04'), isActive: false, isExtinguishing: false },
    ];

    for (let i = 0; i < 30; i += 1) {
      const plan = selectSimulationTickPlan(candidates);
      expect(plan).not.toBeNull();
      expect(plan!.transition).toBe('anomaly');
      expect(plan!.visualStatus).not.toBe('aman');
      expect(['kebakaran', 'asap_tinggi', 'siaga']).toContain(plan!.visualStatus);
    }
  });

  it('always recovers an active node when all eligible nodes are active', () => {
    const candidates: SimulationNodeCandidate[] = [
      { vertex: makeVertex('LWG-03'), isActive: true, isExtinguishing: false },
      { vertex: makeVertex('LWG-04'), isActive: true, isExtinguishing: false },
    ];

    const plan = selectSimulationTickPlan(candidates, sequenceRng([0.1, 0.5]));
    expect(plan).not.toBeNull();
    expect(plan!.transition).toBe('recovery');
    expect(plan!.visualStatus).toBe('aman');
    expect(plan!.statusLabel).toBe('Aman');
    expect(plan!.tempC).toBeLessThan(33);
    expect(plan!.smokePpm).toBeLessThan(110);
  });

  it('generates telemetry matching kebakaran, asap_tinggi, and siaga thresholds', () => {
    const candidates: SimulationNodeCandidate[] = [
      { vertex: makeVertex('LWG-03'), isActive: false, isExtinguishing: false },
    ];

    // tierRoll < 0.4 -> kebakaran
    const firePlan = selectSimulationTickPlan(candidates, sequenceRng([0.0, 0.2, 0.5, 0.5, 0.5, 0.5]));
    expect(firePlan!.visualStatus).toBe('kebakaran');
    expect(firePlan!.statusLabel).toBe('Kebakaran');
    expect(firePlan!.tempC).toBeGreaterThanOrEqual(50);
    expect(firePlan!.smokePpm).toBeGreaterThanOrEqual(350);

    // 0.4 <= tierRoll < 0.75 -> asap_tinggi
    const smokePlan = selectSimulationTickPlan(candidates, sequenceRng([0.0, 0.55, 0.5, 0.5, 0.5, 0.5]));
    expect(smokePlan!.visualStatus).toBe('asap_tinggi');
    expect(smokePlan!.statusLabel).toBe('Asap Tinggi');
    expect(smokePlan!.tempC).toBeGreaterThanOrEqual(38);
    expect(smokePlan!.tempC).toBeLessThan(50);
    expect(smokePlan!.smokePpm).toBeGreaterThanOrEqual(180);
    expect(smokePlan!.smokePpm).toBeLessThan(350);

    // tierRoll >= 0.75 -> siaga
    const alertPlan = selectSimulationTickPlan(candidates, sequenceRng([0.0, 0.85, 0.5, 0.5, 0.5, 0.5]));
    expect(alertPlan!.visualStatus).toBe('siaga');
    expect(alertPlan!.statusLabel).toBe('Siaga');
    expect(alertPlan!.tempC).toBeGreaterThanOrEqual(33);
    expect(alertPlan!.tempC).toBeLessThan(38);
    expect(alertPlan!.smokePpm).toBeGreaterThanOrEqual(110);
    expect(alertPlan!.smokePpm).toBeLessThan(180);
  });

  it('supports both anomaly and recovery transitions when mixed nodes exist', () => {
    const candidates: SimulationNodeCandidate[] = [
      { vertex: makeVertex('LWG-03'), isActive: false, isExtinguishing: false },
      { vertex: makeVertex('LWG-04'), isActive: true, isExtinguishing: false },
    ];

    // First roll < 0.75 -> anomaly on safe node
    const anomalyPlan = selectSimulationTickPlan(candidates, sequenceRng([0.3, 0.0, 0.2, 0.5]));
    expect(anomalyPlan!.transition).toBe('anomaly');
    expect(anomalyPlan!.targetNode.id).toBe('LWG-03');

    // First roll >= 0.75 -> recovery on active node
    const recoveryPlan = selectSimulationTickPlan(candidates, sequenceRng([0.8, 0.0, 0.5]));
    expect(recoveryPlan!.transition).toBe('recovery');
    expect(recoveryPlan!.targetNode.id).toBe('LWG-04');
    expect(recoveryPlan!.visualStatus).toBe('aman');
  });
});
