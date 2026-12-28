import { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  FolderDown,
  FolderUp,
  MapPin,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearAllAttendanceRecords,
  deleteAttendanceRecord,
  exportBackupJson,
  getLocalDateString,
  importBackupJson,
  updateAttendanceRecord,
} from '../db/attendanceDb';
import { exportAttendanceToExcel } from '../utils/excelExporter';
import { downloadBlob } from '../utils/photoStamper';
import BlobImage from './BlobImage';
import ConfirmModal from './ConfirmModal';

export default function AttendanceLogView({ records, onRecordsChanged }) {
  const backupInputRef = useRef(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [dateMode, setDateMode] = useState('all'); // all | today | range
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [previewRecord, setPreviewRecord] = useState(null);
  const [feedback, setFeedback] = useState('');

  const todayStr = getLocalDateString();

  const uniqueClasses = useMemo(() => {
    const set = new Set();
    records.forEach((r) => {
      if (r.classSession) set.add(r.classSession);
    });
    return Array.from(set).sort();
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (dateMode === 'today' && rec.date !== todayStr) return false;
      if (dateMode === 'range') {
        if (startDate && rec.date < startDate) return false;
        if (endDate && rec.date > endDate) return false;
      }
      if (classFilter !== 'all' && rec.classSession !== classFilter) return false;
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;

      if (q) {
        const haystack = [
          rec.recordId,
          rec.studentName,
          rec.classSession,
          rec.areaName,
          rec.fullAddress,
          rec.date,
          rec.status,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [records, searchQuery, dateMode, startDate, endDate, classFilter, statusFilter, todayStr]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    dateMode !== 'all' ||
    classFilter !== 'all' ||
    statusFilter !== 'all';

  const notify = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3500);
  };

  const buildFilterSummary = () => {
    const parts = [];
    if (dateMode === 'today') parts.push(`Today (${todayStr})`);
    else if (dateMode === 'range') parts.push(`Range (${startDate || '...'} to ${endDate || '...'})`);
    if (classFilter !== 'all') parts.push(`Class: ${classFilter}`);
    if (statusFilter !== 'all') parts.push(`Status: ${statusFilter}`);
    if (searchQuery.trim()) parts.push(`Search: "${searchQuery.trim()}"`);
    return parts.length > 0 ? parts.join(' • ') : 'All Records';
  };

  const handleExportExcel = (exportAll = false) => {
    const target = exportAll ? records : filteredRecords;
    if (target.length === 0) {
      notify('No records to export.');
      return;
    }
    const label = exportAll ? 'All Records' : buildFilterSummary();
    const filename = exportAttendanceToExcel(target, label);
    notify(`Exported ${target.length} record(s) to ${filename}`);
  };

  const handleToggleStatus = async (rec) => {
    const nextStatus = rec.status === 'Present' ? 'Late' : 'Present';
    await updateAttendanceRecord(rec.id, { status: nextStatus });
    onRecordsChanged?.();
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await deleteAttendanceRecord(deleteTarget.id);
    setDeleteTarget(null);
    onRecordsChanged?.();
    notify('Record deleted.');
  };

  const handleClearAllConfirm = async () => {
    await clearAllAttendanceRecords();
    setClearModalOpen(false);
    onRecordsChanged?.();
    notify('All local attendance records cleared.');
  };

  const handleExportBackup = async () => {
    const blob = await exportBackupJson();
    const filename = `GeoAttend_Backup_${todayStr}.json`;
    downloadBlob(blob, filename);
    notify(`Backup saved: ${filename}`);
  };

  const handleImportBackup = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const count = await importBackupJson(file);
      onRecordsChanged?.();
      notify(`Imported ${count} new record(s) from backup.`);
    } catch (err) {
      notify(err?.message || 'Backup import failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Primary Excel Export */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Attendance Log
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Showing <span className="font-semibold text-slate-700 dark:text-slate-200">{filteredRecords.length}</span> of{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">{records.length}</span> locally stored entries
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExportExcel(false)}
            disabled={filteredRecords.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 shadow-sm shadow-emerald-600/20 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export to Excel (.xlsx)
            {hasActiveFilters && filteredRecords.length > 0 ? ` (${filteredRecords.length})` : ''}
          </button>

          {hasActiveFilters && records.length > filteredRecords.length && (
            <button
              type="button"
              onClick={() => handleExportExcel(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Export All ({records.length})
            </button>
          )}

          <button
            type="button"
            onClick={handleExportBackup}
            disabled={records.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
            title="Download full JSON backup including photos"
          >
            <FolderDown className="w-4 h-4 text-indigo-500" />
            Backup
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            title="Restore records from a GeoAttend JSON backup"
          >
            <FolderUp className="w-4 h-4 text-indigo-500" />
            Import
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportBackup}
          />

          <button
            type="button"
            onClick={() => setClearModalOpen(true)}
            disabled={records.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-40 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Clear All
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs sm:text-sm font-medium text-indigo-800 dark:text-indigo-200">
          {feedback}
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, ID, class, area..."
              className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          {/* Date Preset */}
          <div className="md:col-span-3 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
            <select
              value={dateMode}
              onChange={(e) => setDateMode(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <option value="all">All Dates</option>
              <option value="today">Today Only</option>
              <option value="range">Date Range</option>
            </select>
          </div>

          {/* Class Filter */}
          <div className="md:col-span-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <option value="all">All Classes</option>
              {uniqueClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <option value="all">All Status</option>
              <option value="Present">Present</option>
              <option value="Late">Late</option>
            </select>
          </div>
        </div>

        {dateMode === 'range' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
              From:
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
              To:
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </label>
          </div>
        )}
      </div>

      {/* Empty State */}
      {filteredRecords.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 text-center">
          <FileSpreadsheet className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {records.length === 0 ? 'No attendance records captured yet' : 'No matching records'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {records.length === 0
              ? 'Capture your first GPS-stamped attendance photo from the Capture tab.'
              : 'Try adjusting your search query or date/class filters.'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Data Table */}
          <div className="hidden md:block bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">Photo</th>
                    <th className="py-3.5 px-3">Record / Student</th>
                    <th className="py-3.5 px-3">Class / Session</th>
                    <th className="py-3.5 px-3">Date &amp; Time</th>
                    <th className="py-3.5 px-3">Location &amp; GPS</th>
                    <th className="py-3.5 px-3">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {filteredRecords.map((rec) => (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setPreviewRecord(rec)}
                          className="w-16 h-12 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 hover:ring-2 hover:ring-indigo-500 transition-all block"
                          title="View stamped photo"
                        >
                          <BlobImage
                            blob={rec.photoBlob}
                            alt={rec.photoFilename}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {rec.studentName || 'Unassigned Student'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">{rec.recordId}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                        {rec.classSession || <span className="text-slate-400">General</span>}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {rec.displayDate || rec.date}
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {rec.time}
                        </div>
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <div className="flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200 truncate">
                          <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span className="truncate">{rec.areaName}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {typeof rec.latitude === 'number' && typeof rec.longitude === 'number'
                            ? `${rec.latitude.toFixed(5)}, ${rec.longitude.toFixed(5)}`
                            : 'No GPS coordinates'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(rec)}
                          title="Click to toggle Present / Late"
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold transition-colors ${
                            rec.status === 'Late'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                          }`}
                        >
                          {rec.status}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => downloadBlob(rec.photoBlob, rec.photoFilename)}
                            disabled={!rec.photoBlob}
                            className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Download stamped photo"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Delete record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {filteredRecords.map((rec) => (
              <div
                key={rec.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs flex gap-3"
              >
                <button
                  type="button"
                  onClick={() => setPreviewRecord(rec)}
                  className="w-20 h-20 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700"
                >
                  <BlobImage
                    blob={rec.photoBlob}
                    alt={rec.photoFilename}
                    className="w-full h-full object-cover"
                  />
                </button>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {rec.studentName || 'Unassigned Student'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {rec.classSession || 'General'} • {rec.recordId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(rec)}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                        rec.status === 'Late'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                      }`}
                    >
                      {rec.status}
                    </button>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 truncate flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                    {rec.areaName}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] font-mono text-slate-400">
                      {rec.displayDate} {rec.time}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => downloadBlob(rec.photoBlob, rec.photoFilename)}
                        disabled={!rec.photoBlob}
                        className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10"
                        aria-label="Download photo"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rec)}
                        className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10"
                        aria-label="Delete record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Photo Quick Preview Modal */}
      {previewRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          onClick={() => setPreviewRecord(null)}
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {previewRecord.studentName || 'Unassigned Student'} — {previewRecord.recordId}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {previewRecord.areaName} • {previewRecord.displayDate} {previewRecord.time}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-950 p-2 max-h-[75vh] flex items-center justify-center">
              <BlobImage
                blob={previewRecord.photoBlob}
                alt={previewRecord.photoFilename}
                className="max-h-[70vh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Single Confirm */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Attendance Record?"
        message={`This will permanently remove ${
          deleteTarget?.studentName || deleteTarget?.recordId || 'this record'
        } and its stamped photo from local device storage.`}
        confirmLabel="Delete Record"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Clear All Confirm */}
      <ConfirmModal
        open={clearModalOpen}
        title="Clear All Local Records?"
        message={`This will permanently delete all ${records.length} attendance record(s) and stamped photos from IndexedDB on this device. Consider exporting to Excel or JSON Backup first.`}
        confirmLabel="Clear Everything"
        onConfirm={handleClearAllConfirm}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  );
}
