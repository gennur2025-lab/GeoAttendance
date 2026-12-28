# GeoAttend — Student Attendance PWA

**Created by Gennur**

GeoAttend is a cross-platform, offline-first Progressive Web App (PWA) for student attendance tracking using live camera capture, GPS location stamping, reverse geocoding, local IndexedDB photo storage, and formatted Excel (`.xlsx`) export.

## Features
- **Live Camera (`MediaDevices API`)**: Front/rear camera toggle, live GPS/clock HUD overlay, and manual photo upload fallback.
- **GPS & Reverse Geocoding**: High-accuracy `Geolocation API` with OpenStreetMap Nominatim area resolution and offline coordinate fallback.
- **Photo Stamping & Watermark**: Canvas-burned metadata banner (Area, Address, Coordinates, Date/Time, Student/Class, Status) + `"Created by Gennur"` watermark saved as JPEG blobs in IndexedDB (`Dexie.js`).
- **Excel Export (`SheetJS`)**: Formatted `.xlsx` attendance reports with custom banner/footer, workbook properties (`Author: Gennur`), auto-sized columns, date/class filters, and JSON backup/restore.
- **Installable PWA**: Configured with relative paths, `manifest.json`, Service Worker (`sw.js`), and custom icons (`192x192`, `512x512` maskable, `180x180` Apple Touch Icon).

## Deploy to GitHub Pages (HTTPS)

> Live Camera and Geolocation APIs require `https://` (automatically provided by GitHub Pages) or `localhost`.

1. Create a new repository on GitHub (e.g., `geoattend`).
2. Push this project to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: GeoAttend PWA"
   git branch -M main
   git remote add origin https://github.com/<YOUR_USERNAME>/geoattend.git
   git push -u origin main
   ```
3. In your GitHub repository, open **Settings → Pages → Build and deployment**, and set **Source** to **GitHub Actions**.
4. The included workflow `.github/workflows/deploy.yml` will automatically build `dist/` and publish your live HTTPS PWA at `https://<YOUR_USERNAME>.github.io/geoattend/`.
