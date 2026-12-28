import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  SwitchCamera,
  Upload,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import {
  addAttendanceRecord,
  generateRecordId,
  getDisplayDateString,
  getLocalDateString,
  getTimeString,
  updateAttendanceRecord,
} from '../db/attendanceDb';
import { formatCoordinates } from '../utils/locationService';
import { downloadBlob, stampAttendancePhoto } from '../utils/photoStamper';
import BlobImage from './BlobImage';

export default function CaptureView({ locationState, onRefreshLocation, onRecordSaved }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const [facingMode, setFacingMode] = useState('environment');
  const [cameraStatus, setCameraStatus] = useState('starting'); // starting | ready | denied | unavailable
  const [cameraError, setCameraError] = useState('');
  const [clockNow, setClockNow] = useState(() => new Date());

  const [studentName, setStudentName] = useState('');
  const [classSession, setClassSession] = useState(
    () => localStorage.getItem('geoattend_last_class') || ''
  );
  const [status, setStatus] = useState('Present');

  const [capturing, setCapturing] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [lastSavedRecord, setLastSavedRecord] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  // Ticking real-time clock every second
  useEffect(() => {
    const id = setInterval(() => setClockNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Remember class session convenience
  useEffect(() => {
    localStorage.setItem('geoattend_last_class', classSession);
  }, [classSession]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(
    async (requestedMode) => {
      stopCameraStream();
      setCameraStatus('starting');
      setCameraError('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('unavailable');
        setCameraError(
          'Camera API unavailable. Ensure you are running on https:// or localhost, or use Upload Photo Manually.'
        );
        return;
      }

      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedMode },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch {
          // Fallback without strict facingMode (e.g. desktop webcams)
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraStatus('ready');
      } catch (err) {
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraStatus('denied');
          setCameraError(
            'Camera permission was denied. Allow camera access in your browser site settings, or upload a photo manually below.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraStatus('unavailable');
          setCameraError(
            'No camera device detected on this computer. Use "Upload Photo Manually" below to stamp and log attendance.'
          );
        } else {
          setCameraStatus('unavailable');
          setCameraError(
            err?.message || 'Unable to start camera. Try again or upload a photo manually.'
          );
        }
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    startCamera(facingMode);
    return () => stopCameraStream();
  }, [facingMode, startCamera, stopCameraStream]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const processAndSaveSource = async (imageSource, mirror = false) => {
    setCapturing(true);
    try {
      const now = new Date();
      const dateStr = getLocalDateString(now);
      const displayDate = getDisplayDateString(now);
      const timeStr = getTimeString(now);
      const recordId = await generateRecordId(dateStr);

      const safeTimeForFile = timeStr.replaceAll(':', '-');
      const photoFilename = `GeoAttend_${dateStr}_${safeTimeForFile}_${recordId}.jpg`;

      const areaName =
        locationState.areaName ||
        (locationState.latitude !== null ? 'GPS Coordinates Locked' : 'Location Unavailable');
      const fullAddress =
        locationState.fullAddress ||
        (locationState.latitude !== null
          ? formatCoordinates(locationState.latitude, locationState.longitude)
          : 'Enable GPS location for address stamping');

      const stampedBlob = await stampAttendancePhoto(imageSource, {
        areaName,
        fullAddress,
        latitude: locationState.latitude,
        longitude: locationState.longitude,
        accuracy: locationState.accuracy,
        date: dateStr,
        displayDate,
        time: timeStr,
        studentName: studentName.trim(),
        classSession: classSession.trim(),
        status,
        recordId,
        mirror,
      });

      const record = {
        recordId,
        studentName: studentName.trim(),
        classSession: classSession.trim(),
        date: dateStr,
        displayDate,
        time: timeStr,
        timestamp: now.getTime(),
        areaName,
        fullAddress,
        latitude: locationState.latitude,
        longitude: locationState.longitude,
        accuracy: locationState.accuracy,
        photoFilename,
        photoBlob: stampedBlob,
        photoSize: stampedBlob.size,
        status,
      };

      const saved = await addAttendanceRecord(record);
      setLastSavedRecord(saved);
      setStudentName('');
      onRecordSaved?.();
      showToast(`Saved ${recordId} locally!`);
    } catch (err) {
      showToast(err?.message || 'Failed to capture and stamp photo.');
    } finally {
      setCapturing(false);
    }
  };

  const handleCaptureClick = async () => {
    if (cameraStatus !== 'ready' || !videoRef.current || capturing) return;
    setFlashActive(true);
    setTimeout(() => setFlashActive(false), 180);
    await processAndSaveSource(videoRef.current, facingMode === 'user');
  };

  const handleManualFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = async () => {
      try {
        await processAndSaveSource(img, false);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('Could not read the selected image file.');
    };
    img.src = url;
  };

  const handleQuickUpdateLast = async (field, value) => {
    if (!lastSavedRecord) return;
    const updated = await updateAttendanceRecord(lastSavedRecord.id, { [field]: value });
    setLastSavedRecord(updated);
    onRecordSaved?.();
  };

  const renderLocationBadge = () => {
    const { status: locStatus, isOffline } = locationState;
    if (locStatus === 'fetching') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 backdrop-blur-md">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Fetching GPS...
        </span>
      );
    }
    if (locStatus === 'locked' && isOffline) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/20 text-amber-200 border border-amber-400/30 backdrop-blur-md">
          <WifiOff className="w-3.5 h-3.5" />
          Offline Mode (GPS Locked)
        </span>
      );
    }
    if (locStatus === 'locked') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          GPS Locked
        </span>
      );
    }
    if (locStatus === 'denied') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-500/20 text-rose-200 border border-rose-400/30 backdrop-blur-md">
          <ShieldAlert className="w-3.5 h-3.5" />
          GPS Permission Denied
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-500/30 text-slate-200 border border-slate-400/30 backdrop-blur-md">
        <WifiOff className="w-3.5 h-3.5" />
        Offline / Unavailable
      </span>
    );
  };

  const formattedClock = getTimeString(clockNow);
  const formattedDate = getDisplayDateString(clockNow);

  return (
    <div className="space-y-5">
      {/* Top Status & HTTPS Notice */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Live Attendance Capture
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            GPS-stamped photos are watermarked &amp; saved 100% locally in IndexedDB.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <Clock className="w-3.5 h-3.5 text-indigo-500" />
            <span>
              {formattedDate} • <span className="font-mono font-semibold">{formattedClock}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onRefreshLocation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-xs transition-colors"
            title="Refresh GPS location"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-emerald-500 ${
                locationState.status === 'fetching' ? 'animate-spin' : ''
              }`}
            />
            Refresh GPS
          </button>
        </div>
      </div>

      {/* Permission / HTTPS guidance alert when needed */}
      {(cameraStatus === 'denied' || locationState.status === 'denied') && (
        <div className="rounded-2xl p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-semibold">Camera or Location Permission Required</p>
            <p className="text-amber-800 dark:text-amber-300/90">
              Click the lock/settings icon in your browser&apos;s address bar and set{' '}
              <strong>Camera</strong> and <strong>Location</strong> to <strong>Allow</strong>, then
              reload or tap Refresh GPS. Note: browsers only allow Camera &amp; Geolocation on{' '}
              <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono">
                https://
              </code>{' '}
              or{' '}
              <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono">
                localhost
              </code>
              .
            </p>
          </div>
        </div>
      )}

      {/* Main 2-column grid on desktop: Left = Viewfinder, Right = Metadata & Last Capture */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Camera Viewfinder Card */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="relative aspect-4/3 sm:aspect-video bg-slate-950 overflow-hidden">
            {/* Live video stream */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                facingMode === 'user' ? '-scale-x-100' : ''
              } ${cameraStatus === 'ready' ? 'opacity-100' : 'opacity-0'}`}
            />

            {/* Capture flash overlay */}
            {flashActive && (
              <div className="absolute inset-0 bg-white/80 pointer-events-none transition-opacity" />
            )}

            {/* Camera fallback / loading state */}
            {cameraStatus !== 'ready' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-300 bg-slate-900/95">
                {cameraStatus === 'starting' ? (
                  <>
                    <Loader2 className="w-10 h-10 text-indigo-400 animate-spin mb-3" />
                    <p className="text-sm font-medium text-white">Initializing live camera...</p>
                  </>
                ) : (
                  <>
                    <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center mb-3">
                      <Camera className="w-7 h-7 text-slate-400" />
                    </div>
                    <p className="text-sm font-semibold text-white mb-1">Camera Unavailable</p>
                    <p className="text-xs text-slate-400 max-w-sm mb-4">{cameraError}</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => startCamera(facingMode)}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                      >
                        Retry Camera
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 transition-colors inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Photo Manually
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Top HUD Overlay: Location Status Pill + Subtle Viewfinder Watermark */}
            <div className="absolute top-3 inset-x-3 flex items-start justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
                {renderLocationBadge()}
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-950/45 text-white/75 border border-white/15 backdrop-blur-sm">
                  Created by Gennur
                </span>
                {cameraStatus === 'ready' && (
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                    }
                    className="pointer-events-auto p-2 rounded-full bg-slate-950/55 hover:bg-slate-900/80 text-white border border-white/20 backdrop-blur-md transition-colors"
                    title="Switch Front / Rear Camera"
                    aria-label="Switch Camera"
                  >
                    <SwitchCamera className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Live Telemetry Overlay Badge */}
            <div className="absolute bottom-3 inset-x-3 pointer-events-none">
              <div className="rounded-2xl bg-slate-950/70 backdrop-blur-md border border-white/15 px-3.5 py-2.5 text-white shadow-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300 truncate">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {locationState.areaName || 'Waiting for GPS lock...'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-300 truncate">
                    {locationState.latitude !== null
                      ? `${formatCoordinates(locationState.latitude, locationState.longitude)}${
                          locationState.accuracy ? ` (±${locationState.accuracy}m)` : ''
                        }`
                      : locationState.errorMessage || 'Acquiring coordinates...'}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <div className="text-[11px] text-slate-300">{formattedDate}</div>
                  <div className="text-sm font-mono font-bold text-white leading-tight">
                    {formattedClock}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Shutter & Manual Upload Action Bar */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={capturing}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <Upload className="w-4 h-4 text-indigo-500" />
              Upload Photo Manually
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleManualFileChange}
            />

            <button
              type="button"
              onClick={handleCaptureClick}
              disabled={cameraStatus !== 'ready' || capturing}
              className="inline-flex items-center gap-2.5 px-6 py-3 rounded-2xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-400 dark:disabled:bg-slate-700 disabled:cursor-not-allowed shadow-lg shadow-indigo-600/25 active:scale-[0.98] transition-all"
            >
              {capturing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Stamping...
                </>
              ) : (
                <>
                  <span className="w-4 h-4 rounded-full bg-white ring-4 ring-white/30" />
                  Capture Attendance
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Column: Student/Class Quick Inputs & Last Captured Preview */}
        <div className="lg:col-span-5 space-y-5">
          {/* Quick Entry Form Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-indigo-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Attendance Details
                </h3>
              </div>
              <span className="text-[11px] font-medium text-slate-400">
                Optional before/after capture
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Student Name / Roll No
                </label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g., Aarav Sharma (CS-104)"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Class / Subject / Session
                </label>
                <input
                  type="text"
                  value={classSession}
                  onChange={(e) => setClassSession(e.target.value)}
                  placeholder="e.g., CS-301 • Morning Lab"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Attendance Status
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {['Present', 'Late'].map((option) => {
                    const active = status === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setStatus(option)}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                          active
                            ? option === 'Present'
                              ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
              <span>Requires https:// or localhost for Camera/GPS</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                Offline Ready
              </span>
            </div>
          </div>

          {/* Last Captured Stamp Preview Card */}
          {lastSavedRecord && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-emerald-200 dark:border-emerald-800/60 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Latest Stamped Photo
                  </span>
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {lastSavedRecord.recordId}
                </span>
              </div>

              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
                <BlobImage
                  blob={lastSavedRecord.photoBlob}
                  alt={lastSavedRecord.photoFilename}
                  className="w-full max-h-56 object-contain mx-auto"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={lastSavedRecord.studentName}
                  onChange={(e) => handleQuickUpdateLast('studentName', e.target.value)}
                  placeholder="Edit Student Name..."
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(lastSavedRecord.photoBlob, lastSavedRecord.photoFilename)
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Photo
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-indigo-600 text-white text-xs sm:text-sm font-semibold shadow-xl border border-white/10 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toastMsg}
        </div>
      )}
    </div>
  );
}
