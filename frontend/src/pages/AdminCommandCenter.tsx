import React, { useCallback, useEffect, useState } from 'react';
import { Map as MapIcon, Cpu, Radio, Database, BookOpen, ArrowLeft, LogOut, RefreshCw } from 'lucide-react';
import { Logo } from '../components/Logo';
import { MapView } from '../components/MapView';
import { DeviceSchematicSim } from '../components/DeviceSchematicSim';
import { MonitorNodesTab } from '../components/MonitorNodesTab';
import { AdminDSInspector } from '../components/AdminDSInspector';
import { HowItWorksTab } from '../components/HowItWorksTab';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { FullSystemSnapshot } from '../types';

type CommandTab = 'map' | 'device' | 'nodes' | 'ds' | 'how';

interface AdminCommandCenterProps {
  onBackToOverview: () => void;
}

export const AdminCommandCenter: React.FC<AdminCommandCenterProps> = ({ onBackToOverview }) => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<CommandTab>('map');
  const [snapshot, setSnapshot] = useState<FullSystemSnapshot | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [simNodeId, setSimNodeId] = useState<string | null>(null);
  const [highlightedRoute, setHighlightedRoute] = useState<[number, number][] | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      const data = await apiRequest<FullSystemSnapshot>('/admin-ds/snapshot');
      setSnapshot(data);
    } catch (err) {
      console.error('Command center snapshot error:', err);
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const handleGlobalUndo = useCallback(async () => {
    try {
      await apiRequest('/admin-ds/stack/undo', { method: 'POST' });
      await loadSnapshot();
    } catch {
      // Ignore if stack empty
    }
  }, [loadSnapshot]);

  // Global Ctrl+Z shortcut for Stack Undo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        handleGlobalUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleGlobalUndo]);

  const tabs: Array<{ id: CommandTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'map', label: '1. Peta Live View', icon: MapIcon },
    { id: 'device', label: '2. Perangkat & Simulasi', icon: Cpu },
    { id: 'nodes', label: '3. Titik Pantau / Posko', icon: Radio },
    { id: 'ds', label: '4. Struktur Data (Inspektor)', icon: Database },
    { id: 'how', label: '5. Cara Kerja', icon: BookOpen },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Dark Command Center Navbar */}
      <header className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Logo size={34} variant="dark" subtitle="Command Center 5 Tab • Admin" />
            <button
              onClick={onBackToOverview}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Ringkasan
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadSnapshot}
              title="Muat ulang data real-time"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-300"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <span className="hidden md:inline text-xs text-slate-300">{user?.name}</span>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </div>

        {/* 5-Tab Navigation Bar */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto pb-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 flex-1">
        {!snapshot ? (
          <div className="py-20 text-center text-sm text-slate-500">
            Memuat data real-time Tahura Raden Soerjo &amp; 6 struktur data...
          </div>
        ) : (
          <>
            {activeTab === 'map' && (
              <MapView
                snapshot={snapshot}
                focusedNodeId={focusedNodeId}
                highlightedRoute={highlightedRoute}
                onRefresh={loadSnapshot}
                onOpenDeviceSim={(nodeId) => {
                  setSimNodeId(nodeId);
                  setActiveTab('device');
                }}
                onUndo={handleGlobalUndo}
              />
            )}

            {activeTab === 'device' && (
              <DeviceSchematicSim
                nodes={snapshot.nodes}
                initialNodeId={simNodeId}
                onSelectNode={(nodeId) => setSimNodeId(nodeId)}
                onJumpToMap={(nodeId) => {
                  setFocusedNodeId(nodeId);
                  setActiveTab('map');
                }}
                onRefresh={loadSnapshot}
              />
            )}

            {activeTab === 'nodes' && (
              <MonitorNodesTab
                nodes={snapshot.nodes}
                onJumpToMap={(nodeId) => {
                  setFocusedNodeId(nodeId);
                  setActiveTab('map');
                }}
                onJumpToSim={(nodeId) => {
                  setSimNodeId(nodeId);
                  setActiveTab('device');
                }}
              />
            )}

            {activeTab === 'ds' && (
              <AdminDSInspector
                snapshot={snapshot}
                onRefresh={loadSnapshot}
                onFocusMapNode={(nodeId) => {
                  setFocusedNodeId(nodeId);
                  setActiveTab('map');
                }}
                onShowRouteOnMap={(coords) => {
                  setHighlightedRoute(coords);
                  setActiveTab('map');
                }}
              />
            )}

            {activeTab === 'how' && <HowItWorksTab />}
          </>
        )}
      </main>
    </div>
  );
};
