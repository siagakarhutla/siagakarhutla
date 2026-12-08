import React, { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Send,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Thermometer,
  Wind,
  Droplets,
  Sprout,
  Radio,
  Flame,
} from 'lucide-react';
import { MonitorNode } from '../types';
import { apiRequest } from '../lib/api';
import {
  IoTHardwareSchematic,
  IOT_COMPONENT_SPECS,
  IoTComponentKey,
} from './IoTHardwareSchematic';
import {
  TerrainSimulationDiorama,
  ExtinguishPhase,
} from './TerrainSimulationDiorama';

interface DeviceSchematicSimProps {
  nodes: MonitorNode[];
  initialNodeId?: string | null;
  onSelectNode?: (nodeId: string) => void;
  onJumpToMap?: (nodeId: string) => void;
  onRefresh: () => Promise<void>;
}

const TARGET_NORMAL = {
  tempC: 24.6,
  smokePpm: 38,
  humidityPct: 70,
  soilMoisturePct: 72,
};

export const DeviceSchematicSim: React.FC<DeviceSchematicSimProps> = ({
  nodes,
  initialNodeId,
  onSelectNode,
  onJumpToMap,
  onRefresh,
}) => {
  const defaultNodeId = initialNodeId || nodes[0]?.id || 'LWG-03';
  const [selectedNodeId, setSelectedNodeId] = useState(defaultNodeId);
  const [tempC, setTempC] = useState(28);
  const [smokePpm, setSmokePpm] = useState(55);
  const [humidityPct, setHumidityPct] = useState(64);
  const [soilMoisturePct, setSoilMoisturePct] = useState(62);
  const [activeComp, setActiveComp] = useState<IoTComponentKey>('esp32');
  const [showPowerRails, setShowPowerRails] = useState(true);
  const [sending, setSending] = useState(false);
  const [extinguishPhase, setExtinguishPhase] = useState<ExtinguishPhase>('idle');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const timersRef = useRef<number[]>([]);

  const clearScheduledTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearScheduledTimers();
    };
  }, []);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  // Sync sliders with the selected node's live telemetry when switching nodes or after refresh
  useEffect(() => {
    if (extinguishPhase !== 'idle' || !selectedNode) return;
    setTempC(Number(selectedNode.tempC.toFixed(1)));
    setSmokePpm(Math.round(selectedNode.smokePpm));
    setHumidityPct(Math.round(selectedNode.humidityPct));
    setSoilMoisturePct(Math.round(selectedNode.soilMoisturePct));
  }, [
    selectedNodeId,
    selectedNode?.tempC,
    selectedNode?.smokePpm,
    selectedNode?.humidityPct,
    selectedNode?.soilMoisturePct,
    extinguishPhase,
  ]);
  const selectedNodeCode = selectedNode?.code ?? selectedNodeId;
  const selectedNodeName = selectedNode?.name ?? 'Titik Pantau';
  const isExtinguishing = extinguishPhase !== 'idle';

  const applyPreset = (preset: 'normal' | 'siaga' | 'kebakaran' | 'asap') => {
    if (isExtinguishing) return;
    if (preset === 'normal') {
      setTempC(25.2);
      setSmokePpm(40);
      setHumidityPct(70);
      setSoilMoisturePct(72);
    } else if (preset === 'siaga') {
      setTempC(35.8);
      setSmokePpm(135);
      setHumidityPct(44);
      setSoilMoisturePct(38);
    } else if (preset === 'kebakaran') {
      setTempC(64.5);
      setSmokePpm(475);
      setHumidityPct(18);
      setSoilMoisturePct(14);
    } else {
      setTempC(41.5);
      setSmokePpm(310);
      setHumidityPct(32);
      setSoilMoisturePct(28);
    }
  };

  const handleSendTelemetry = async () => {
    setSending(true);
    setFeedback(null);
    try {
      await apiRequest('/simulation/telemetry', {
        method: 'POST',
        body: JSON.stringify({
          nodeId: selectedNodeId,
          tempC,
          smokePpm,
          humidityPct,
          soilMoisturePct,
        }),
      });
      await onRefresh();
      setFeedback({
        type: 'success',
        message: `Paket telemetri simulasi berhasil dikirim untuk ${selectedNodeCode} dan tersinkron ke Peta Taktis.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? `Gagal mengirim telemetri (${err.message}). Pastikan server backend aktif.`
            : 'Gagal mengirim paket telemetri.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleSimulateExtinguish = () => {
    if (isExtinguishing || sending) return;
    clearScheduledTimers();
    setFeedback(null);

    const startTemp = tempC;
    const startSmoke = smokePpm;
    const startHum = humidityPct;
    const startSoil = soilMoisturePct;

    // Phase 1: TRC foot responder walks in from trail edge
    setExtinguishPhase('approaching');

    // Phase 2: Spray water & smoothly cool parameters down to Normal/Aman
    const sprayTimer = window.setTimeout(() => {
      setExtinguishPhase('spraying');
      const totalSteps = 16;
      let step = 0;

      const stepInterval = window.setInterval(() => {
        step += 1;
        const progress = Math.min(1, step / totalSteps);
        setTempC(Number((startTemp + (TARGET_NORMAL.tempC - startTemp) * progress).toFixed(1)));
        setSmokePpm(Math.round(startSmoke + (TARGET_NORMAL.smokePpm - startSmoke) * progress));
        setHumidityPct(Math.round(startHum + (TARGET_NORMAL.humidityPct - startHum) * progress));
        setSoilMoisturePct(
          Math.round(startSoil + (TARGET_NORMAL.soilMoisturePct - startSoil) * progress),
        );

        if (step >= totalSteps) {
          window.clearInterval(stepInterval);
        }
      }, 100);

      timersRef.current.push(stepInterval);
    }, 850);

    // Phase 3: Steam dissipates & sync normalized state to backend
    const coolingTimer = window.setTimeout(async () => {
      setExtinguishPhase('cooling');
      try {
        await apiRequest('/simulation/quick-action', {
          method: 'POST',
          body: JSON.stringify({ nodeId: selectedNodeId, preset: 'padam' }),
        });
        await onRefresh();
        setFeedback({
          type: 'success',
          message: `Regu TRC berhasil memadamkan titik api dan mendinginkan lahan pada ${selectedNodeCode}.`,
        });
      } catch (err) {
        setFeedback({
          type: 'error',
          message:
            err instanceof Error
              ? `Gagal menyinkronkan pemadaman (${err.message}).`
              : 'Gagal menyinkronkan status pemadaman.',
        });
      }
    }, 2600);

    // Phase 4: Finish animation cleanly
    const finishTimer = window.setTimeout(() => {
      setExtinguishPhase('idle');
    }, 3550);

    timersRef.current.push(sprayTimer, coolingTimer, finishTimer);
  };

  const predictedLevel =
    tempC >= 50 || smokePpm >= 350
      ? { label: 'KEBAKARAN (Tinggi)', cls: 'bg-red-600 text-white' }
      : tempC >= 38 || smokePpm >= 180
      ? { label: 'ASAP TINGGI (Sedang)', cls: 'bg-amber-500 text-white' }
      : tempC >= 33 || smokePpm >= 110 || (soilMoisturePct <= 25 && tempC >= 30)
      ? { label: 'SIAGA (Rendah)', cls: 'bg-yellow-500 text-slate-900' }
      : { label: 'NORMAL / AMAN', cls: 'bg-emerald-600 text-white' };

  const compDetail = IOT_COMPONENT_SPECS[activeComp];

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left: Realistic Interactive Virtual Hardware Schematic */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-canvas-line p-4 sm:p-5 space-y-4 min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Cpu className="w-5 h-5 text-emerald-700" /> Skematik Node Sensor Karhutla Virtual (ESP32 + LoRa)
            </h2>
            <p className="text-xs text-slate-500">
              Klik tiap komponen perangkat keras pada papan skematik untuk melihat jalur pin dan cara kerjanya.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPowerRails((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                showPowerRails
                  ? 'bg-slate-900 text-amber-300 border-slate-700'
                  : 'bg-slate-100 text-slate-600 border-slate-300'
              }`}
            >
              {showPowerRails ? 'Jalur Daya: Tampil' : 'Jalur Daya: Sembunyi'}
            </button>
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${predictedLevel.cls}`}>
              {predictedLevel.label}
            </span>
          </div>
        </div>

        {/* Wokwi-style Precision Pin-to-Pin Hardware Schematic */}
        <IoTHardwareSchematic
          selectedNodeCode={selectedNodeCode}
          tempC={tempC}
          smokePpm={smokePpm}
          humidityPct={humidityPct}
          soilMoisturePct={soilMoisturePct}
          activeComp={activeComp}
          onSelectComp={setActiveComp}
          isTransmitting={sending}
          showPowerRails={showPowerRails}
        />

        {/* Selected Component Technical Detail Card */}
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-emerald-950">{compDetail.title}</div>
            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-semibold text-[10px]">
              {compDetail.roleBadge}
            </span>
          </div>
          <div className="font-mono text-[11px] text-emerald-800">{compDetail.pins}</div>
          <p className="text-slate-700 leading-relaxed pt-0.5">{compDetail.desc}</p>
          <div className="pt-2 flex flex-wrap gap-1.5">
            {compDetail.connections.map((conn, idx) => (
              <span
                key={`conn-${idx}`}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold ${conn.colorClass}`}
              >
                {conn.from} → {conn.to} <span className="opacity-75">({conn.signal})</span>
              </span>
            ))}
          </div>
        </div>

        {/* Live JSON Telemetry Packet Preview */}
        <div className="rounded-xl bg-slate-900 text-emerald-300 p-3.5 font-mono text-[11px] overflow-x-auto">
          <div className="text-slate-400 mb-1 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emerald-400" /> Pratinjau Paket JSON Telemetri (Simulasi LoRa → Gateway Posko):
          </div>
          <pre>
            {JSON.stringify(
              {
                device: 'ESP32-WROOM-32',
                gateway: 'LoRa SX1278 (433MHz)',
                nodeId: selectedNodeId,
                tempC,
                smokePpm,
                humidityPct,
                soilMoisturePct,
              },
              null,
              2,
            )}
          </pre>
        </div>
      </div>

      {/* Right: Terrain Diorama Animation (Top) + Controls & 4 Real-Time Sliders (Bottom) */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-canvas-line p-4 sm:p-5 space-y-4 min-w-0">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-600" /> Simulasi Visual Lahan &amp; Kontrol Sensor
          </h3>
          <p className="text-xs text-slate-500">
            Geser 4 parameter sensor untuk melihat perubahan tanah, udara, kabut asap, dan api secara langsung.
          </p>
        </div>

        {/* Interactive Terrain Cross-Section & TRC Extinguishing Animation */}
        <TerrainSimulationDiorama
          nodeCode={selectedNodeCode}
          nodeName={selectedNodeName}
          tempC={tempC}
          smokePpm={smokePpm}
          humidityPct={humidityPct}
          soilMoisturePct={soilMoisturePct}
          extinguishPhase={extinguishPhase}
        />

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Titik Pantau Target</label>
          <select
            value={selectedNodeId}
            disabled={isExtinguishing}
            onChange={(e) => {
              setSelectedNodeId(e.target.value);
              onSelectNode?.(e.target.value);
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white disabled:opacity-60"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.code} — {n.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">Preset Skenario Uji 1-Klik</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => applyPreset('normal')}
              disabled={isExtinguishing}
              className="py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 border border-emerald-300 text-emerald-900 text-xs font-bold"
            >
              Normal / Aman
            </button>
            <button
              onClick={() => applyPreset('siaga')}
              disabled={isExtinguishing}
              className="py-2 px-3 rounded-xl bg-yellow-50 hover:bg-yellow-100 disabled:opacity-50 border border-yellow-300 text-yellow-900 text-xs font-bold"
            >
              Siaga
            </button>
            <button
              onClick={() => applyPreset('asap')}
              disabled={isExtinguishing}
              className="py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 disabled:opacity-50 border border-amber-300 text-amber-900 text-xs font-bold"
            >
              Asap Tebal
            </button>
            <button
              onClick={() => applyPreset('kebakaran')}
              disabled={isExtinguishing}
              className="py-2 px-3 rounded-xl bg-red-50 hover:bg-red-100 disabled:opacity-50 border border-red-300 text-red-900 text-xs font-bold"
            >
              Kebakaran Aktif
            </button>
          </div>
        </div>

        {/* 4 Independent Real-Time Sliders */}
        <div className="space-y-3.5">
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span className="flex items-center gap-1.5 text-red-700">
                <Thermometer className="w-3.5 h-3.5" /> Suhu Permukaan (DHT22)
              </span>
              <span className="font-mono">{tempC.toFixed(1)}°C</span>
            </div>
            <input
              type="range"
              min={15}
              max={85}
              step={0.5}
              disabled={isExtinguishing}
              value={tempC}
              onChange={(e) => setTempC(Number(e.target.value))}
              className="w-full accent-red-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span className="flex items-center gap-1.5 text-amber-700">
                <Wind className="w-3.5 h-3.5" /> Kadar Gas Asap / CO (MQ-2/7)
              </span>
              <span className="font-mono">{smokePpm} ppm</span>
            </div>
            <input
              type="range"
              min={10}
              max={600}
              step={5}
              disabled={isExtinguishing}
              value={smokePpm}
              onChange={(e) => setSmokePpm(Number(e.target.value))}
              className="w-full accent-amber-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span className="flex items-center gap-1.5 text-sky-700">
                <Droplets className="w-3.5 h-3.5" /> Kelembapan Udara (DHT22)
              </span>
              <span className="font-mono">{humidityPct}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={95}
              step={1}
              disabled={isExtinguishing}
              value={humidityPct}
              onChange={(e) => setHumidityPct(Number(e.target.value))}
              className="w-full accent-sky-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span className="flex items-center gap-1.5 text-emerald-700">
                <Sprout className="w-3.5 h-3.5" /> Kelembapan Tanah (Sensor Tanah)
              </span>
              <span className="font-mono">{soilMoisturePct}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={95}
              step={1}
              disabled={isExtinguishing}
              value={soilMoisturePct}
              onChange={(e) => setSoilMoisturePct(Number(e.target.value))}
              className="w-full accent-emerald-600"
            />
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-3 py-2.5 text-xs font-medium flex items-start justify-between gap-2 ${
              feedback.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-start gap-2">
              {feedback.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
            {feedback.type === 'success' && onJumpToMap && (
              <button
                type="button"
                onClick={() => onJumpToMap(selectedNodeId)}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
              >
                <MapPin className="w-3 h-3" /> Lihat di Peta
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            onClick={handleSendTelemetry}
            disabled={sending || isExtinguishing}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold"
          >
            <Send className="w-3.5 h-3.5" /> {sending ? 'Mengirim...' : 'Kirim Paket Telemetri'}
          </button>
          <button
            onClick={handleSimulateExtinguish}
            disabled={sending || isExtinguishing}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />{' '}
            {isExtinguishing ? 'Memadamkan...' : 'Simulasi Pemadaman'}
          </button>
        </div>
      </div>
    </div>
  );
};
