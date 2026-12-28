const geocodeCache = new Map();

export function formatCoordinates(lat, lon) {
  if (typeof lat !== 'number' || typeof lon !== 'number') {
    return 'Coordinates unavailable';
  }
  return `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
}

export async function reverseGeocode(lat, lon) {
  const coordString = formatCoordinates(lat, lon);

  if (!navigator.onLine) {
    return {
      areaName: 'Offline GPS Mode',
      fullAddress: `GPS: ${coordString} (Offline)`,
      isOffline: true,
    };
  }

  const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lon)}&zoom=18&addressdetails=1`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`Geocoder returned ${response.status}`);
    }

    const data = await response.json();
    const addr = data.address || {};

    const primaryArea =
      addr.neighbourhood ||
      addr.suburb ||
      addr.quarter ||
      addr.road ||
      addr.pedestrian ||
      addr.campus ||
      addr.amenity ||
      addr.village ||
      addr.town ||
      addr.city_district ||
      addr.city ||
      'Pinned Location';

    const locality = addr.city || addr.town || addr.village || addr.county || addr.state || '';
    const areaName =
      locality && primaryArea !== locality ? `${primaryArea}, ${locality}` : primaryArea;

    const fullAddress = data.display_name || `${areaName} (${coordString})`;

    const result = {
      areaName,
      fullAddress,
      isOffline: false,
    };
    geocodeCache.set(cacheKey, result);
    return result;
  } catch {
    return {
      areaName: navigator.onLine ? 'GPS Coordinates Locked' : 'Offline GPS Mode',
      fullAddress: `Lat ${lat.toFixed(6)}, Lon ${lon.toFixed(6)}`,
      isOffline: !navigator.onLine,
    };
  }
}

export function fetchCurrentGpsPosition() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject({
        code: 'UNAVAILABLE',
        message: 'Geolocation is not supported by this browser.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy || 0),
        });
      },
      (err) => {
        let code = 'ERROR';
        let message = 'Unable to acquire GPS signal.';
        if (err.code === 1) {
          code = 'DENIED';
          message = 'Location permission denied. Enable GPS access in browser site settings.';
        } else if (err.code === 2) {
          code = 'UNAVAILABLE';
          message = 'Location signal unavailable. Check device GPS/Wi-Fi.';
        } else if (err.code === 3) {
          code = 'TIMEOUT';
          message = 'GPS lock timed out. Try refreshing location.';
        }
        reject({ code, message });
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      }
    );
  });
}
