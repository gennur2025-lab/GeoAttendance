import { useMemo } from 'react';
import {
  Activity,
  BookOpen,
  CalendarCheck,
  Clock,
  Database,
  HardDrive,
  MapPin,
  Users,
} from 'lucide-react';
import { getLocalDateString } from '../db/attendanceDb';
import { formatBytes } from '../utils/formatters';
import BlobImage from './BlobImage';

export default function DashboardView({ records, storageStats, onNavigate }) {
  const todayStr = getLocalDateString();

  const stats = useMemo(() => {
    const todayRecords = records.filter((r) => r.date === todayStr);
    const todayPresent = todayRecords.filter((r) => r.status === 'Present').length;
    const todayLate = todayRecords.filter((r) => r.status === 'Late').length;

    const studentSet = new Set();
    const sessionCounts = new Map();

    records.forEach((r) => {
      if (r.studentName?.trim()) studentSet.add(r.studentName.trim().toLowerCase());
      const cls = r.classSession?.trim() || 'General';
      sessionCounts.set(cls, (sessionCounts.get(cls) || 0) + 1);
    });

    const topSessions = Array.from(sessionCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      todayCount: todayRecords.length,
      todayPresent,
      todayLate,
      totalCount: records.length,
      uniqueStudents: studentSet.size,
      uniqueSessions: sessionCounts.size,
      topSessions,
    };
  }, [records, todayStr]);

  const photoBytes = storageStats?.photoBytes || 0;
  const quotaBytes = storageStats?.browserQuotaBytes || null;
  const usageBytes = storageStats?.browserUsageBytes ?? photoBytes;
  const quotaPercent =
    quotaBytes && quotaBytes > 0 ? Math.min(100, (usageBytes / quotaBytes) * 100) : null;

  const recentFeed = records.slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Dashboard &amp; Local Stats
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Real-time overview of offline attendance logs and IndexedDB storage.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate?.('capture')}
          className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition-colors"
        >
          + New Attendance Stamp
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Captured Today
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CalendarCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white">
            {stats.todayCount}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
              {stats.todayPresent} Present
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
              {stats.todayLate} Late
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Unique Students
            </span>
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white">
            {stats.uniqueStudents}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Across <strong className="text-slate-700 dark:text-slate-200">{stats.totalCount}</strong>{' '}
            total attendance logs
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Classes / Sessions
            </span>
            <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white">
            {stats.uniqueSessions}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Active subjects logged locally
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Local Storage Used
            </span>
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <HardDrive className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white">
            {formatBytes(photoBytes)}
          </div>
          <div className="mt-2 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Database className="w-3 h-3 text-emerald-500" />
              IndexedDB Offline Photos
              {quotaBytes ? ` • ${formatBytes(quotaBytes)} quota` : ''}
            </p>
            {quotaPercent !== null && (
              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full"
                  style={{ width: `${Math.max(quotaPercent, 2)}%` }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Grid: Recent Activity Feed & Class Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Activity */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Attendance Activity
              </h3>
            </div>
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate?.('log')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                View full log →
              </button>
            )}
          </div>

          {recentFeed.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No recent activity yet. Capture an attendance photo to see it here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentFeed.map((rec) => (
                <div key={rec.id} className="py-3 flex items-center gap-3 first:pt-0 last:pb-0">
                  <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                    <BlobImage
                      blob={rec.photoBlob}
                      alt={rec.photoFilename}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {rec.studentName || 'Unassigned Student'}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          rec.status === 'Late'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-emerald-500" />
                        {rec.areaName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                        <Clock className="w-3 h-3" />
                        {rec.displayDate} {rec.time}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sessions Breakdown */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <BookOpen className="w-4 h-4 text-emerald-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Sessions Breakdown
            </h3>
          </div>

          {stats.topSessions.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Class and session counts will appear once attendance is logged.
            </div>
          ) : (
            <div className="space-y-3.5">
              {stats.topSessions.map(([sessionName, count]) => {
                const pct = stats.totalCount > 0 ? Math.round((count / stats.totalCount) * 100) : 0;
                return (
                  <div key={sessionName} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate pr-2">
                        {sessionName}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-linear-to-r from-indigo-500 to-emerald-500"
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
