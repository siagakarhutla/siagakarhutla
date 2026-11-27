import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { ReporterDashboard } from './pages/ReporterDashboard';
import { ResponderDashboard } from './pages/ResponderDashboard';
import { AdminOverview } from './pages/AdminOverview';
import { AdminCommandCenter } from './pages/AdminCommandCenter';

const RoleRouter: React.FC = () => {
  const { user, loading } = useAuth();
  const [adminView, setAdminView] = useState<'overview' | 'command'>('command');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Memuat sesi SiagaKarhutla...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (user.role === 'reporter') {
    return <ReporterDashboard />;
  }

  if (user.role === 'responder') {
    return <ResponderDashboard />;
  }

  return adminView === 'overview' ? (
    <AdminOverview onOpenCommandCenter={() => setAdminView('command')} />
  ) : (
    <AdminCommandCenter onBackToOverview={() => setAdminView('overview')} />
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <RoleRouter />
    </AuthProvider>
  );
};

export default App;
