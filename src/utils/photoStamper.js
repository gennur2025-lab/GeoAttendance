function wrapText(ctx, text, maxWidth, maxLines = 2) {
  if (!text) return [];
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  // Truncate last line with ellipsis if text exceeded maxLines
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 4) {
      last = last.slice(0, -1);
    }
    if (words.join(' ').length > lines.join(' ').length) {
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function stampAttendancePhoto(source, meta) {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth || source.width;
  const srcHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight || source.height;

  if (!srcWidth || !srcHeight) {
    throw new Error('Image source has zero dimensions.');
  }

  // Normalize resolution for sharp readability and reasonable IndexedDB storage
  const maxDim = 1600;
  const minWidth = 960;
  let targetWidth = srcWidth;
  let targetHeight = srcHeight;

  if (Math.max(targetWidth, targetHeight) > maxDim) {
    const scale = maxDim / Math.max(targetWidth, targetHeight);
    targetWidth = Math.round(targetWidth * scale);
    targetHeight = Math.round(targetHeight * scale);
  } else if (targetWidth < minWidth) {
    const scale = minWidth / targetWidth;
    targetWidth = Math.round(targetWidth * scale);
    targetHeight = Math.round(targetHeight * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');

  // Draw base image (mirror horizontally if front-facing live camera requested)
  ctx.save();
  if (meta.mirror) {
    ctx.translate(targetWidth, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
  ctx.restore();

  const scaleFactor = targetWidth / 1200;
  const pad = Math.round(28 * scaleFactor);

  // 1. Subtle top-right corner watermark: "Created by Gennur"
  ctx.save();
  const wmFontSize = Math.max(13, Math.round(16 * scaleFactor));
  ctx.font = `600 ${wmFontSize}px Inter, system-ui, -apple-system, sans-serif`;
  const wmText = 'Created by Gennur';
  const wmWidth = ctx.measureText(wmText).width + pad * 0.9;
  const wmHeight = Math.round(wmFontSize * 1.9);
  const wmX = targetWidth - wmWidth - Math.round(18 * scaleFactor);
  const wmY = Math.round(18 * scaleFactor);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  drawRoundedRect(ctx, wmX, wmY, wmWidth, wmHeight, wmHeight / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(wmText, wmX + wmWidth / 2, wmY + wmHeight / 2 + 0.5);
  ctx.restore();

  // 2. Bottom semi-transparent metadata banner
  const titleFontSize = Math.max(18, Math.round(24 * scaleFactor));
  const bodyFontSize = Math.max(13, Math.round(17 * scaleFactor));
  const smallFontSize = Math.max(12, Math.round(14 * scaleFactor));
  const lineGap = Math.round(6 * scaleFactor);

  const rightPanelWidth = Math.round(230 * scaleFactor);
  const leftTextMaxWidth = targetWidth - pad * 2 - rightPanelWidth - Math.round(20 * scaleFactor);

  ctx.font = `500 ${bodyFontSize}px Inter, system-ui, -apple-system, sans-serif`;
  const addressText = meta.fullAddress || 'Location address unavailable';
  const addressLines = wrapText(ctx, addressText, leftTextMaxWidth, 2);

  const hasStudentOrClass = Boolean(meta.studentName || meta.classSession);
  const studentLine = [
    meta.studentName ? `Student: ${meta.studentName}` : null,
    meta.classSession ? `Class: ${meta.classSession}` : null,
  ]
    .filter(Boolean)
    .join('  •  ');

  const bannerHeight =
    pad * 1.45 +
    titleFontSize +
    lineGap +
    addressLines.length * (bodyFontSize + lineGap) +
    (bodyFontSize + lineGap) +
    (hasStudentOrClass ? bodyFontSize + lineGap * 1.3 : 0);

  const bannerY = targetHeight - bannerHeight;

  // Semi-transparent slate backdrop
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.fillRect(0, bannerY, targetWidth, bannerHeight);

  // Crisp top accent stripe (Indigo -> Emerald)
  const stripeGrad = ctx.createLinearGradient(0, bannerY, targetWidth, bannerY);
  stripeGrad.addColorStop(0, '#4F46E5');
  stripeGrad.addColorStop(0.6, '#10B981');
  stripeGrad.addColorStop(1, '#4F46E5');
  ctx.fillStyle = stripeGrad;
  ctx.fillRect(0, bannerY, targetWidth, Math.max(3, Math.round(4 * scaleFactor)));

  let cursorY = bannerY + pad * 0.8;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Emerald GPS pin indicator + Area Name
  const dotR = Math.round(6 * scaleFactor);
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(pad + dotR, cursorY + titleFontSize * 0.52, dotR, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `700 ${titleFontSize}px Inter, system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  const areaTitle = meta.areaName || 'GeoAttend Stamp';
  ctx.fillText(areaTitle, pad + dotR * 2 + Math.round(10 * scaleFactor), cursorY, leftTextMaxWidth);
  cursorY += titleFontSize + lineGap;

  // Full Address lines
  ctx.font = `400 ${bodyFontSize}px Inter, system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = '#CBD5E1';
  for (const line of addressLines) {
    ctx.fillText(line, pad, cursorY, leftTextMaxWidth);
    cursorY += bodyFontSize + lineGap;
  }

  // Coordinates + Date & Time
  const coordPart =
    typeof meta.latitude === 'number' && typeof meta.longitude === 'number'
      ? `Lat: ${meta.latitude.toFixed(6)}, Lon: ${meta.longitude.toFixed(6)}${
          meta.accuracy ? ` (±${meta.accuracy}m)` : ''
        }`
      : 'GPS Coordinates: Unavailable';
  const dateTimePart = `${meta.displayDate || meta.date} • ${meta.time}`;
  ctx.font = `600 ${bodyFontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace`;
  ctx.fillStyle = '#A7F3D0';
  ctx.fillText(`${coordPart}   |   ${dateTimePart}`, pad, cursorY, leftTextMaxWidth);
  cursorY += bodyFontSize + lineGap;

  // Optional Student / Class batch
  if (hasStudentOrClass) {
    ctx.font = `600 ${bodyFontSize}px Inter, system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = '#E0E7FF';
    ctx.fillText(studentLine, pad, cursorY, leftTextMaxWidth);
  }

  // Right-side badge block: Status pill + Record ID + subtle Creator mark
  const rightX = targetWidth - pad;
  const badgeTop = bannerY + pad * 0.75;
  const isLate = meta.status === 'Late';
  const pillText = (meta.status || 'Present').toUpperCase();
  ctx.font = `700 ${smallFontSize}px Inter, system-ui, -apple-system, sans-serif`;
  const pillW = Math.max(Math.round(92 * scaleFactor), ctx.measureText(pillText).width + 28 * scaleFactor);
  const pillH = Math.round(smallFontSize * 1.9);

  ctx.fillStyle = isLate ? 'rgba(245, 158, 11, 0.22)' : 'rgba(16, 185, 129, 0.22)';
  drawRoundedRect(ctx, rightX - pillW, badgeTop, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.strokeStyle = isLate ? '#F59E0B' : '#10B981';
  ctx.lineWidth = Math.max(1.5, 1.5 * scaleFactor);
  ctx.stroke();

  ctx.fillStyle = isLate ? '#FCD34D' : '#6EE7B7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, rightX - pillW / 2, badgeTop + pillH / 2 + 0.5);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `500 ${smallFontSize}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(meta.recordId || 'GeoAttend', rightX, badgeTop + pillH + Math.round(8 * scaleFactor));

  ctx.font = `500 ${Math.max(11, Math.round(12 * scaleFactor))}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
  ctx.fillText('Created by Gennur', rightX, targetHeight - Math.round(20 * scaleFactor));

  ctx.restore();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode stamped JPEG image.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      0.88
    );
  });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
