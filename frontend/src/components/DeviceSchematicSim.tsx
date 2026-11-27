import React, { useState } from 'react';
import { Cpu, Send, CheckCircle2, Thermometer, Wind, Droplets, Radio } from 'lucide-react';
import { MonitorNode } from '../types';
import { apiRequest } from '../lib/api';

interface DeviceSchematicSimProps {
  nodes: MonitorNode[];
  initialNodeId?: string | null;
  onRefresh: () => Promise<void>;
}

const COMPONENT_INFO: Record<string, { title: string; pins: string; desc: string }> = {
  esp32: {
    title: 'ESP32-WROOM-32 (Mikrokontroler Utama)',
    pins: 'Wi-Fi / LoRa Gateway • 3.3V Logic • ADC1 & GPIO',
    desc: 'Membaca data analog/digital dari sensor DHT22 dan MQ-2/MQ-7, mengemas payload JSON telemetri, dan mengirimkannya ke endpoint POST /api/simulation/telemetry.',
  },
  dht22: {
    title: 'DHT22 / AM2302 (Sensor Suhu & Kelembapan)',
    pins: 'VCC → 3.3V | DATA → GPIO4 (Pull-up 10kΩ) | GND → GND',
    desc: 'Mengukur suhu udara permukaan (°C) dan kelembapan relatif (%). Suhu ≥ 50°C atau kelembapan rendah memicu status kebakaran/siaga.',
  },
  mq2: {
    title: 'MQ-2 / MQ-7 (Sensor Gas Asap & Karbon Monoksida)',
    pins: 'VCC → 5V | AOUT → GPIO34 (ADC1_CH6) | GND → GND',
    desc: 'Mendeteksi konsentrasi asap dan gas CO (ppm). Nilai ≥ 180 ppm memicu peringatan Asap Tinggi dan ≥ 350 ppm memicu status Kebakaran.',
  },
  oled: {
    title: 'OLED SSD1306 & Buzzer Alarm Lapangan',
    pins: 'SDA → GPIO21 | SCL → GPIO22 | BUZZER → GPIO18',
    desc: 'Menampilkan pembacaan lokal di posko/titik pantau dan membunyikan alarm lokal saat ambang batas darurat terlampaui.',
  },
};

export const DeviceSchematicSim: React.FC<DeviceSchematicSimProps> = ({
  nodes,
  initialNodeId,
  onRefresh,
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState(initialNodeId || nodes[0]?.id || 'LWG-03');
  const [tempC, setTempC] = useState(28);
  const [smokePpm, setSmokePpm] = useState(55);
  const [humidityPct, setHumidityPct] = useState(64);
  const [activeComp, setActiveComp] = useState<string>('esp32');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const applyPreset = (preset: 'normal' | 'siaga' | 'kebakaran' | 'asap') => {
    if (preset === 'normal') {
      setTempC(25.2);
      setSmokePpm(40);
      setHumidityPct(70);
    } else if (preset === 'siaga') {
      setTempC(35.8);
      setSmokePpm(135);
      setHumidityPct(44);
    } else if (preset === 'kebakaran') {
      setTempC(62.4);
      setSmokePpm(460);
      setHumidityPct(18);
    } else {
      setTempC(41.5);
      setSmokePpm(310);
      setHumidityPct(32);
    }
  };

  const handleSendTelemetry = async () => {
    setSending(true);
    setFeedback(null);
    try {
      await apiRequest('/simulation/telemetry', {
        method: 'POST',
        body: JSON.stringify({ nodeId: selectedNodeId, tempC, smokePpm, humidityPct }),
      });
      await onRefresh();
      setFeedback(`Paket telemetri JSON berhasil dikirim untuk ${selectedNodeId} dan tersinkron ke Peta Live.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal mengirim paket telemetri.');
    } finally {
      setSending(false);
    }
  };

  const predictedLevel =
    tempC >= 50 || smokePpm >= 350
      ? { label: 'KEBAKARAN (Tinggi)', cls: 'bg-red-600 text-white' }
      : tempC >= 38 || smokePpm >= 180
      ? { label: 'ASAP TINGGI (Sedang)', cls: 'bg-amber-500 text-white' }
      : tempC >= 33 || smokePpm >= 110
      ? { label: 'SIAGA (Rendah)', cls: 'bg-yellow-500 text-slate-900' }
      : { label: 'NORMAL / AMAN', cls: 'bg-emerald-600 text-white' };

  const compDetail = COMPONENT_INFO[activeComp];

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Left: Interactive Virtual Hardware Schematic */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Cpu className="w-5 h-5 text-emerald-700" /> Skematik Node Sensor Karhutla Virtual (ESP32)
            </h2>
            <p className="text-xs text-slate-500">
              Klik komponen pada skematik untuk melihat jalur pin dan cara kerjanya tanpa perangkat IoT fisik.
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${predictedLevel.cls}`}>
            {predictedLevel.label}
          </span>
        </div>

        {/* Interactive SVG Wiring Diagram */}
        <div className="rounded-2xl bg-slate-950 p-4 border border-slate-800 overflow-x-auto">
          <svg viewBox="0 0 640 270" className="w-full h-auto min-w-[520px]">
            {/* Wiring lines */}
            <line x1="160" y1="70" x2="255" y2="115" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="5 3" />
            <line x1="160" y1="195" x2="255" y2="155" stroke="#f59e0b" strokeWidth="2.5" strokeDasharray="5 3" />
            <line x1="395" y1="135" x2="475" y2="135" stroke="#34d399" strokeWidth="2.5" />

            {/* Pin labels */}
            <text x="175" y="78" fill="#7dd3fc" fontSize="10" fontFamily="monospace">GPIO4 (DATA)</text>
            <text x="172" y="196" fill="#fcd34d" fontSize="10" fontFamily="monospace">GPIO34 (ADC1)</text>
            <text x="404" y="126" fill="#6ee7b7" fontSize="10" fontFamily="monospace">I2C / GPIO18</text>

            {/* DHT22 */}
            <g className="cursor-pointer" onClick={() => setActiveComp('dht22')}>
              <rect
                x="24"
                y="32"
                width="136"
                height="76"
                rx="12"
                fill={activeComp === 'dht22' ? '#0c4a6e' : '#1e293b'}
                stroke={activeComp === 'dht22' ? '#38bdf8' : '#475569'}
                strokeWidth="2"
              />
              <text x="40" y="58" fill="#ffffff" fontSize="12" fontWeight="bold">Sensor DHT22</text>
              <text x="40" y="76" fill="#7dd3fc" fontSize="11" fontFamily="monospace">
                {tempC}°C | RH {humidityPct}%
              </text>
              <text x="40" y="94" fill="#94a3b8" fontSize="10">Suhu &amp; Kelembapan</text>
            </g>

            {/* MQ-2/MQ-7 */}
            <g className="cursor-pointer" onClick={() => setActiveComp('mq2')}>
              <rect
                x="24"
                y="156"
                width="136"
                height="76"
                rx="12"
                fill={activeComp === 'mq2' ? '#78350f' : '#1e293b'}
                stroke={activeComp === 'mq2' ? '#f59e0b' : '#475569'}
                strokeWidth="2"
              />
              <text x="40" y="182" fill="#ffffff" fontSize="12" fontWeight="bold">Sensor MQ-2/7</text>
              <text x="40" y="200" fill="#fcd34d" fontSize="11" fontFamily="monospace">
                CO: {smokePpm} ppm
              </text>
              <text x="40" y="218" fill="#94a3b8" fontSize="10">Gas Asap &amp; CO</text>
            </g>

            {/* ESP32 Core */}
            <g className="cursor-pointer" onClick={() => setActiveComp('esp32')}>
              <rect
                x="255"
                y="70"
                width="140"
                height="130"
                rx="14"
                fill={activeComp === 'esp32' ? '#064e3b' : '#0f172a'}
                stroke={activeComp === 'esp32' ? '#34d399' : '#64748b'}
                strokeWidth="2.5"
              />
              <text x="275" y="102" fill="#ffffff" fontSize="13" fontWeight="bold">ESP32-WROOM</text>
              <text x="275" y="122" fill="#6ee7b7" fontSize="10" fontFamily="monospace">Wi-Fi / HTTP POST</text>
              <text x="275" y="142" fill="#cbd5e1" fontSize="10" fontFamily="monospace">Node: {selectedNodeId}</text>
              <rect x="275" y="156" width="100" height="24" rx="6" fill="#059669" />
              <text x="290" y="172" fill="#ffffff" fontSize="10" fontWeight="bold">JSON Telemetry</text>
            </g>

            {/* OLED + Buzzer */}
            <g className="cursor-pointer" onClick={() => setActiveComp('oled')}>
              <rect
                x="475"
                y="84"
                width="140"
                height="102"
                rx="12"
                fill={activeComp === 'oled' ? '#451a03' : '#1e293b'}
                stroke={activeComp === 'oled' ? '#fb923c' : '#475569'}
                strokeWidth="2"
              />
              <text x="492" y="110" fill="#ffffff" fontSize="12" fontWeight="bold">OLED + Buzzer</text>
              <text x="492" y="132" fill="#fdba74" fontSize="10" fontFamily="monospace">
                Status: {tempC >= 50 || smokePpm >= 350 ? 'ALARM ON' : 'STANDBY'}
              </text>
              <text x="492" y="152" fill="#94a3b8" fontSize="10">SSD1306 Display</text>
              <text x="492" y="168" fill="#94a3b8" fontSize="10">Piezoelectric Alarm</text>
            </g>
          </svg>
        </div>

        {/* Selected Component Explanation */}
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 text-xs space-y-1">
          <div className="font-bold text-emerald-950">{compDetail.title}</div>
          <div className="font-mono text-[11px] text-emerald-800">{compDetail.pins}</div>
          <p className="text-slate-700 leading-relaxed pt-1">{compDetail.desc}</p>
        </div>

        {/* Live JSON Packet Preview */}
        <div className="rounded-xl bg-slate-900 text-emerald-300 p-3.5 font-mono text-[11px] overflow-x-auto">
          <div className="text-slate-400 mb-1 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emerald-400" /> Preview Paket JSON Telemetri:
          </div>
          <pre>
            {JSON.stringify(
              {
                device: 'ESP32-WROOM-32',
                nodeId: selectedNodeId,
                tempC,
                smokePpm,
                humidityPct,
              },
              null,
              2,
            )}
          </pre>
        </div>
      </div>

      {/* Right: 1-Click Scenario Presets & Real-Time Sliders */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
        <div>
          <h3 className="text-base font-bold text-slate-900">Kontrol Simulasi &amp; Preset Skenario</h3>
          <p className="text-xs text-slate-500">Pilih titik pantau, atur parameter sensor, dan kirim ke server.</p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Titik Pantau Target</label>
          <select
            value={selectedNodeId}
            onChange={(e) => setSelectedNodeId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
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
              className="py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold"
            >
              Normal / Aman
            </button>
            <button
              onClick={() => applyPreset('siaga')}
              className="py-2 px-3 rounded-xl bg-yellow-50 hover:bg-yellow-100 border border-yellow-300 text-yellow-900 text-xs font-bold"
            >
              Siaga
            </button>
            <button
              onClick={() => applyPreset('asap')}
              className="py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold"
            >
              Asap Tebal
            </button>
            <button
              onClick={() => applyPreset('kebakaran')}
              className="py-2 px-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-300 text-red-900 text-xs font-bold"
            >
              Kebakaran Aktif
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span className="flex items-center gap-1 text-red-700">
                <Thermometer className="w-3.5 h-3.5" /> Suhu Permukaan
              </span>
              <span className="font-mono">{tempC}°C</span>
            </div>
            <input
              type="range"
              min={15}
              max={85}
              step={0.5}
              value={tempC}
              onChange={(e) => setTempC(Number(e.target.value))}
              className="w-full accent-red-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span className="flex items-center gap-1 text-amber-700">
                <Wind className="w-3.5 h-3.5" /> Kadar Gas Asap / CO
              </span>
              <span className="font-mono">{smokePpm} ppm</span>
            </div>
            <input
              type="range"
              min={10}
              max={600}
              step={5}
              value={smokePpm}
              onChange={(e) => setSmokePpm(Number(e.target.value))}
              className="w-full accent-amber-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span className="flex items-center gap-1 text-sky-700">
                <Droplets className="w-3.5 h-3.5" /> Kelembapan Lahan
              </span>
              <span className="font-mono">{humidityPct}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={95}
              step={1}
              value={humidityPct}
              onChange={(e) => setHumidityPct(Number(e.target.value))}
              className="w-full accent-sky-600"
            />
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs text-emerald-900 font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> {feedback}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            onClick={handleSendTelemetry}
            disabled={sending}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold"
          >
            <Send className="w-3.5 h-3.5" /> {sending ? 'Mengirim...' : 'Kirim Paket Telemetri'}
          </button>
          <button
            onClick={async () => {
              applyPreset('normal');
              await apiRequest('/simulation/quick-action', {
                method: 'POST',
                body: JSON.stringify({ nodeId: selectedNodeId, preset: 'padam' }),
              });
              await onRefresh();
              setFeedback(`Simulasi pemadaman selesai untuk ${selectedNodeId}.`);
            }}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Simulasi Pemadaman
          </button>
        </div>
      </div>
    </div>
  );
};
