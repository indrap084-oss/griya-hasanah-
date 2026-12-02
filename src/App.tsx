import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { LoginPage } from './components/LoginPage';
import { ThemeProvider } from './components/ThemeSwitch';
import { WargaDashboard } from './components/WargaDashboard';
import { apiRequest } from './lib/format';
import type { AuthUser, HousingSettings } from './types';

function AppContent() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [settings, setSettings] = useState<HousingSettings | null>(null);
  const [adminNeedsSetup, setAdminNeedsSetup] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);

  const loadPublicSettings = useCallback(async () => {
    try {
      const res = await apiRequest<{
        settings: HousingSettings;
        adminNeedsSetup: boolean;
      }>('/api/public/settings');
      setSettings(res.settings);
      setAdminNeedsSetup(res.adminNeedsSetup);
    } catch {
      // Fallback display config if server is restarting
      setSettings({
        id: 1,
        nama_perumahan: 'Portal IPL Perumahan',
        alamat_perumahan: 'Sistem Pengelolaan Iuran Lingkungan',
        nominal_ipl_default: 250000,
        nama_bank: 'Bank BCA',
        nomor_rekening: '-',
        atas_nama_rekening: 'Kas Lingkungan',
        info_qris: '-',
        logo_filename: null,
        kontak_admin: '-',
      });
    } finally {
      setBootLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPublicSettings();
  }, [loadPublicSettings]);

  function handleLoginSuccess(nextToken: string, nextUser: AuthUser) {
    setToken(nextToken);
    setUser(nextUser);
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    loadPublicSettings();
  }

  if (bootLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-[#0F294A] dark:text-sky-400" />
        <p className="text-sm font-medium">Memuat Portal IPL Perumahan...</p>
      </div>
    );
  }

  if (!token || !user) {
    return (
      <LoginPage
        settings={settings}
        adminNeedsSetup={adminNeedsSetup}
        onLoginSuccess={handleLoginSuccess}
        onAdminSetupComplete={() => setAdminNeedsSetup(false)}
      />
    );
  }

  if (user.role === 'admin' && settings) {
    return (
      <AdminDashboard
        token={token}
        user={user}
        settings={settings}
        onSettingsUpdated={(next) => setSettings(next)}
        onLogout={handleLogout}
      />
    );
  }

  return <WargaDashboard token={token} onLogout={handleLogout} />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}
