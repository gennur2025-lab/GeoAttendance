import { useMemo, useState } from 'react';
import { Download, Images, MapPin, Maximize2, Search, Trash2, X } from 'lucide-react';
import { deleteAttendanceRecord } from '../db/attendanceDb';
import { formatBytes } from '../utils/formatters';
import { downloadBlob } from '../utils/photoStamper';
import BlobImage from './BlobImage';
import ConfirmModal from './ConfirmModal';

export default function GalleryView({ records, onRecordsChanged }) {
  const [search, setSearch] = useState('');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) =>
      [r.studentName, r.classSession, r.areaName, r.recordId, r.date]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [records, search]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteAttendanceRecord(deleteTarget.id);
    if (selectedRecord?.id === deleteTarget.id) setSelectedRecord(null);
    setDeleteTarget(null);
    onRecordsChanged?.();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Stamped Photo Gallery
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Click any stamped photo to inspect full resolution, GPS metadata, or download.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter photos..."
            className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-12 text-center">
          <Images className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {records.length === 0 ? 'No stamped photos yet' : 'No photos match your filter'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Captured attendance photos will appear here immediately.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((rec) => (
            <div
              key={rec.id}
              className="group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
            >
              <div
                className="relative aspect-4/3 bg-slate-950 overflow-hidden cursor-pointer"
                onClick={() => setSelectedRecord(rec)}
              >
                <BlobImage
                  blob={rec.photoBlob}
                  alt={rec.photoFilename}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
                <div className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg bg-slate-950/65 text-white backdrop-blur-sm">
                  <Maximize2 className="w-4 h-4" />
                </div>
                <span
                  className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    rec.status === 'Late'
                      ? 'bg-amber-500/90 text-white'
                      : 'bg-emerald-500/90 text-white'
                  }`}
                >
                  {rec.status}
                </span>
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {rec.studentName || 'Unassigned Student'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                    {rec.areaName}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400">
                    {rec.displayDate} • {rec.time}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400">
                    {formatBytes(rec.photoBlob?.size || rec.photoSize)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => downloadBlob(rec.photoBlob, rec.photoFilename)}
                      disabled={!rec.photoBlob}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(rec)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                      aria-label="Delete photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {selectedRecord.studentName || 'Unassigned Student'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {selectedRecord.recordId} • {selectedRecord.classSession || 'General'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(selectedRecord.photoBlob, selectedRecord.photoFilename)
                  }
                  disabled={!selectedRecord.photoBlob}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selectedRecord)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="bg-slate-950 flex-1 min-h-0 flex items-center justify-center p-3 overflow-auto">
              <BlobImage
                blob={selectedRecord.photoBlob}
                alt={selectedRecord.photoFilename}
                className="max-h-[62vh] w-auto object-contain rounded-xl"
              />
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Location</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {selectedRecord.areaName}
                </span>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 line-clamp-2">
                  {selectedRecord.fullAddress}
                </p>
              </div>
              <div>
                <span className="text-slate-400 block">GPS Coordinates</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {typeof selectedRecord.latitude === 'number'
                    ? `${selectedRecord.latitude.toFixed(6)}, ${selectedRecord.longitude.toFixed(6)}`
                    : 'Unavailable'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Timestamp &amp; File</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {selectedRecord.displayDate} • {selectedRecord.time}
                </span>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] truncate mt-0.5">
                  {selectedRecord.photoFilename}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Stamped Photo?"
        message="This removes the photo and its attendance entry permanently from local IndexedDB storage."
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
