import { GraphVertex } from '../data-structures/RouteGraph.js';

export type TickVisualStatus = 'kebakaran' | 'asap_tinggi' | 'siaga' | 'aman';
export type TickTransitionType = 'anomaly' | 'recovery';

export interface SimulationNodeCandidate {
  vertex: GraphVertex;
  isActive: boolean;
  isExtinguishing: boolean;
}

export interface SimulationTickPlan {
  targetNode: GraphVertex;
  visualStatus: TickVisualStatus;
  statusLabel: string;
  tempC: number;
  smokePpm: number;
  humidityPct: number;
  soilMoisturePct: number;
  transition: TickTransitionType;
}

const STATUS_LABELS: Record<TickVisualStatus, string> = {
  kebakaran: 'Kebakaran',
  asap_tinggi: 'Asap Tinggi',
  siaga: 'Siaga',
  aman: 'Aman',
};

function randomInRange(min: number, max: number, rng: () => number): number {
  return min + rng() * (max - min);
}

function pickRandom<T>(items: T[], rng: () => number): T {
  const index = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[index];
}

/**
 * Select a non-posko monitor node and telemetry readings guaranteed to produce
 * a visible state transition (avoiding no-op ticks on already safe nodes and
 * skipping nodes currently being extinguished by TRC responders).
 */
export function selectSimulationTickPlan(
  candidates: SimulationNodeCandidate[],
  rng: () => number = Math.random,
): SimulationTickPlan | null {
  const eligible = candidates.filter((c) => c.vertex.type !== 'posko' && !c.isExtinguishing);
  if (eligible.length === 0) {
    return null;
  }

  const safeCandidates = eligible.filter((c) => !c.isActive);
  const activeCandidates = eligible.filter((c) => c.isActive);

  let transition: TickTransitionType;
  if (safeCandidates.length > 0 && activeCandidates.length > 0) {
    transition = rng() < 0.75 ? 'anomaly' : 'recovery';
  } else if (safeCandidates.length > 0) {
    transition = 'anomaly';
  } else {
    transition = 'recovery';
  }

  if (transition === 'recovery') {
    const picked = pickRandom(activeCandidates, rng);
    return {
      targetNode: picked.vertex,
      visualStatus: 'aman',
      statusLabel: STATUS_LABELS.aman,
      tempC: Number(randomInRange(24.0, 29.5, rng).toFixed(1)),
      smokePpm: Math.round(randomInRange(30, 75, rng)),
      humidityPct: Math.round(randomInRange(62, 78, rng)),
      soilMoisturePct: Math.round(randomInRange(60, 78, rng)),
      transition: 'recovery',
    };
  }

  const picked = pickRandom(safeCandidates, rng);
  const tierRoll = rng();

  let visualStatus: Exclude<TickVisualStatus, 'aman'>;
  let tempC: number;
  let smokePpm: number;
  let humidityPct: number;
  let soilMoisturePct: number;

  if (tierRoll < 0.4) {
    visualStatus = 'kebakaran';
    tempC = randomInRange(51.0, 65.0, rng);
    smokePpm = randomInRange(360, 480, rng);
    humidityPct = randomInRange(16, 26, rng);
    soilMoisturePct = randomInRange(12, 22, rng);
  } else if (tierRoll < 0.75) {
    visualStatus = 'asap_tinggi';
    tempC = randomInRange(39.0, 47.5, rng);
    smokePpm = randomInRange(195, 325, rng);
    humidityPct = randomInRange(28, 40, rng);
    soilMoisturePct = randomInRange(24, 36, rng);
  } else {
    visualStatus = 'siaga';
    tempC = randomInRange(33.5, 37.4, rng);
    smokePpm = randomInRange(115, 165, rng);
    humidityPct = randomInRange(41, 52, rng);
    soilMoisturePct = randomInRange(35, 48, rng);
  }

  return {
    targetNode: picked.vertex,
    visualStatus,
    statusLabel: STATUS_LABELS[visualStatus],
    tempC: Number(tempC.toFixed(1)),
    smokePpm: Math.round(smokePpm),
    humidityPct: Math.round(humidityPct),
    soilMoisturePct: Math.round(soilMoisturePct),
    transition: 'anomaly',
  };
}
