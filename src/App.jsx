import { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  ClipboardList,
  Download,
  Images,
  LayoutDashboard,
  Moon,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import AttendanceLogView from './components/AttendanceLogView';
import CaptureView from './components/CaptureView';
import DashboardView from './components/DashboardView';
import GalleryView from './components/GalleryView';
import { getAllAttendanceRecords, getStorageStats } from './db/attendanceDb';
import { fetchCurrentGpsPosition, reverseGeocode } from './utils/locationService';

const NAV_ITEMS = [
  { id: 'capture', label: 'Capture', icon: Camera },
  { id: 'log', label: 'Attendance Log', icon: ClipboardList },
  { id: 'gallery', label: 'Photo Gallery', icon: Images },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('capture');
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('geoattend_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [records, setRecords] = useState([]);
  const [storageStats, setStorageStats] = useState(null);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  const [locationState, setLocationState] = useState({
    status: 'fetching', // fetching | locked | denied | unavailable
    latitude: null,
    longitude: null,
    accuracy: null,
    areaName: '',
    fullAddress: '',
    isOffline: !navigator.onLine,
    errorMessage: '',
  });

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('geoattend_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('geoattend_theme', 'light');
    }
  }, [darkMode]);

  // Listen for online/offline & PWA install prompt
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const loadRecords = useCallback(async () => {
    try {
      const [all, stats] = await Promise.all([getAllAttendanceRecords(), getStorageStats()]);
      setRecords(all);
      setStorageStats(stats);
    } catch {
      // ignore initial DB errors
    }
  }, []);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const refreshLocation = useCallback(async () => {
    setLocationState((prev) => ({
      ...prev,
      status: 'fetching',
      errorMessage: '',
    }));

    try {
      const coords = await fetchCurrentGpsPosition();
      const geo = await reverseGeocode(coords.latitude, coords.longitude);
      setLocationState({
        status: 'locked',
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        areaName: geo.areaName,
        fullAddress: geo.fullAddress,
        isOffline: geo.isOffline,
        errorMessage: '',
      });
    } catch (err) {
      setLocationState({
        status: err?.code === 'DENIED' ? 'denied' : 'unavailable',
        latitude: null,
        longitude: null,
        accuracy: null,
        areaName: err?.code === 'DENIED' ? 'Location Permission Denied' : 'Location Unavailable',
        fullAddress: err?.message || '',
        isOffline: !navigator.onLine,
        errorMessage: err?.message || 'Unable to acquire GPS signal.',
      });
    }
  }, []);

  useEffect(() => {
    refreshLocation();
  }, [refreshLocation]);

  // Re-geocode if connection comes back online and coordinates are already locked
  useEffect(() => {
    if (isOnline && locationState.latitude !== null && locationState.isOffline) {
      reverseGeocode(locationState.latitude, locationState.longitude).then((geo) => {
        setLocationState((prev) => ({
          ...prev,
          areaName: geo.areaName,
          fullAddress: geo.fullAddress,
          isOffline: geo.isOffline,
        }));
      });
    }
  }, [isOnline, locationState.latitude, locationState.longitude, locationState.isOffline]);

  const handleInstallClick = async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    await installPromptEvent.userChoice;
    setInstallPromptEvent(null);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800 z-30">
        <div className="p-5 flex items-center gap-3 border-b border-slate-800/80">
          <img
            src="./icon.svg"
            alt="GeoAttend Logo"
            className="w-10 h-10 rounded-xl shadow-md shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold tracking-tight text-white leading-none">
              GeoAttend
            </h1>
            <p className="text-[11px] text-slate-400 mt-1">GPS Camera Attendance</p>
          </div>
        </div>

        <nav className="flex-1 p-3.5 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  active
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.id === 'log' && records.length > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {records.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Controls & Creator Branding */}
        <div className="p-4 border-t border-slate-800/80 space-y-3">
          {installPromptEvent && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              <Download className="w-4 h-4" />
              Install GeoAttend App
            </button>
          )}

          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                isOnline
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isOnline ? 'Online' : 'Offline Mode'}
            </span>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
              title="Toggle Dark / Light Mode"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium tracking-wide">Created by Gennur</span>
            <span className="font-mono text-[10px] text-slate-500">v1.0 PWA</span>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 bg-slate-900/95 backdrop-blur-md text-white px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="./icon.svg" alt="GeoAttend" className="w-8 h-8 rounded-lg" />
          <div>
            <h1 className="text-base font-extrabold leading-none">GeoAttend</h1>
            <p className="text-[10px] text-slate-400 mt-0.5">Created by Gennur</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {installPromptEvent && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 text-white"
            >
              <Download className="w-3.5 h-3.5" />
              Install
            </button>
          )}
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold ${
              isOnline ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {isOnline ? 'Online' : 'Offline'}
          </span>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2 rounded-lg bg-slate-800 text-slate-200"
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Workspace Canvas */}
      <main className="flex-1 md:pl-64 lg:pl-72 pb-24 md:pb-10 relative min-h-screen">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          {activeTab === 'capture' && (
            <CaptureView
              locationState={locationState}
              onRefreshLocation={refreshLocation}
              onRecordSaved={loadRecords}
            />
          )}
          {activeTab === 'log' && (
            <AttendanceLogView records={records} onRecordsChanged={loadRecords} />
          )}
          {activeTab === 'gallery' && (
            <GalleryView records={records} onRecordsChanged={loadRecords} />
          )}
          {activeTab === 'dashboard' && (
            <DashboardView
              records={records}
              storageStats={storageStats}
              onNavigate={setActiveTab}
            />
          )}

          {/* Subtle mobile footer credit line */}
          <footer className="md:hidden mt-8 pt-4 border-t border-slate-200 dark:border-slate-800/80 text-center text-xs text-slate-400 dark:text-slate-500">
            GeoAttend • 100% Offline Local Storage •{' '}
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              Created by Gennur
            </span>
          </footer>
        </div>

        {/* Non-intrusive Corner Watermark on Desktop App Canvas (mobile uses header + footer + viewfinder) */}
        <div
          aria-hidden="true"
          className="hidden md:block pointer-events-none fixed bottom-3 right-5 z-20 select-none"
        >
          <span className="px-2.5 py-1 rounded-full text-[11px] font-medium tracking-wide bg-slate-900/5 dark:bg-white/5 text-slate-500/70 dark:text-slate-400/60 border border-slate-900/10 dark:border-white/10 backdrop-blur-[2px]">
            Created by Gennur
          </span>
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-4 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[11px] font-semibold transition-colors ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5 mb-0.5" />
                <span className="truncate max-w-full">
                  {item.id === 'log'
                    ? 'Log'
                    : item.id === 'gallery'
                    ? 'Gallery'
                    : item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
