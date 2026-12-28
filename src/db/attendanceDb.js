import Dexie from 'dexie';

export const db = new Dexie('GeoAttendDB');

db.version(1).stores({
  records: '++id, recordId, studentName, classSession, date, timestamp, status',
});

export function getLocalDateString(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDisplayDateString(dateObj = new Date()) {
  return dateObj.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getTimeString(dateObj = new Date()) {
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  const ss = String(dateObj.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export async function generateRecordId(dateStr = getLocalDateString()) {
  const compactDate = dateStr.replaceAll('-', '');
  const existingToday = await db.records.where('date').equals(dateStr).count();
  const seq = String(existingToday + 1).padStart(3, '0');
  const rand = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `GA-${compactDate}-${seq}-${rand}`;
}

export async function addAttendanceRecord(record) {
  const id = await db.records.add(record);
  return { ...record, id };
}

export async function updateAttendanceRecord(id, changes) {
  await db.records.update(id, changes);
  return db.records.get(id);
}

export async function deleteAttendanceRecord(id) {
  return db.records.delete(id);
}

export async function clearAllAttendanceRecords() {
  return db.records.clear();
}

export async function getAllAttendanceRecords() {
  return db.records.orderBy('timestamp').reverse().toArray();
}

export async function getStorageStats() {
  const records = await db.records.toArray();
  const photoBytes = records.reduce((sum, r) => sum + (r.photoBlob?.size || r.photoSize || 0), 0);

  let quota = null;
  let usage = null;
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      quota = est.quota ?? null;
      usage = est.usage ?? null;
    } catch {
      // ignore storage estimate errors
    }
  }

  return {
    totalRecords: records.length,
    photoBytes,
    browserUsageBytes: usage,
    browserQuotaBytes: quota,
  };
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function exportBackupJson() {
  const records = await getAllAttendanceRecords();
  const serialized = await Promise.all(
    records.map(async (rec) => ({
      ...rec,
      photoDataUrl: rec.photoBlob ? await blobToDataUrl(rec.photoBlob) : null,
      photoBlob: undefined,
    }))
  );

  const payload = {
    app: 'GeoAttend',
    creator: 'Gennur',
    version: 1,
    exportedAt: new Date().toISOString(),
    count: serialized.length,
    records: serialized,
  };

  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
}

export async function importBackupJson(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed || !Array.isArray(parsed.records)) {
    throw new Error('Invalid GeoAttend backup file format.');
  }

  const existingRecords = await db.records.toArray();
  const existingIds = new Set(existingRecords.map((r) => r.recordId));
  let importedCount = 0;

  for (const item of parsed.records) {
    if (!item.recordId || existingIds.has(item.recordId)) continue;
    const photoBlob = item.photoDataUrl ? dataUrlToBlob(item.photoDataUrl) : null;
    const cleanRecord = {
      recordId: item.recordId,
      studentName: item.studentName || '',
      classSession: item.classSession || '',
      date: item.date || getLocalDateString(),
      displayDate: item.displayDate || item.date || '',
      time: item.time || '00:00:00',
      timestamp: item.timestamp || Date.now(),
      areaName: item.areaName || 'Unknown Location',
      fullAddress: item.fullAddress || '',
      latitude: item.latitude ?? null,
      longitude: item.longitude ?? null,
      accuracy: item.accuracy ?? null,
      photoFilename: item.photoFilename || `${item.recordId}.jpg`,
      photoBlob,
      photoSize: photoBlob?.size || item.photoSize || 0,
      status: item.status === 'Late' ? 'Late' : 'Present',
    };
    await db.records.add(cleanRecord);
    existingIds.add(item.recordId);
    importedCount += 1;
  }

  return importedCount;
}
