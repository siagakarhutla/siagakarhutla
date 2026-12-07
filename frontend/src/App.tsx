import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { ReporterDashboard } from './pages/ReporterDashboard';
import { ResponderDashboard } from './pages/ResponderDashboard';
import { AdminCommandCenter } from './pages/AdminCommandCenter';

const RoleRouter: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas text-sm text-slate-600">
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

  return <AdminCommandCenter />;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <RoleRouter />
    </AuthProvider>
  );
};

export default App;
