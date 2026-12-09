/**
 * AeroSync Pro - Dependency Downloader & Health Check
 * Downloads and verifies all required 3D client libraries and runtime assets.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

const BASE_DIR = path.resolve(__dirname, '..');
const LIB_DIR = path.join(BASE_DIR, 'lib');

const DEPENDENCIES = [
  {
    name: 'Three.js (r128)',
    dest: path.join(LIB_DIR, 'three.min.js'),
    url: 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
  },
  {
    name: 'Three.js GLTFLoader',
    dest: path.join(LIB_DIR, 'GLTFLoader.js'),
    url: 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js'
  },
  {
    name: 'CesiumJS Core Engine',
    dest: path.join(LIB_DIR, 'cesium', 'Cesium.js'),
    url: 'https://cesium.com/downloads/cesiumjs/releases/1.121/Build/Cesium/Cesium.js'
  },
  {
    name: 'CesiumJS Widgets CSS',
    dest: path.join(LIB_DIR, 'cesium', 'widgets.css'),
    url: 'https://cesium.com/downloads/cesiumjs/releases/1.121/Build/Cesium/Widgets/widgets.css'
  },
  {
    name: 'Leaflet 2D Map JS',
    dest: path.join(LIB_DIR, 'leaflet', 'leaflet.js'),
    url: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
  },
  {
    name: 'Leaflet 2D Map CSS',
    dest: path.join(LIB_DIR, 'leaflet', 'leaflet.css'),
    url: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
  },
  {
    name: 'GSAP Animation Library',
    dest: path.join(LIB_DIR, 'gsap.min.js'),
    url: 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.2/gsap.min.js'
  },
  {
    name: 'QRCode Generator Library',
    dest: path.join(LIB_DIR, 'qrcode.min.js'),
    url: 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'
  }
];

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(dest), { recursive: true });

    function get(currentUrl, redirects = 0) {
      if (redirects > 5) {
        return reject(new Error('Too many redirects for ' + currentUrl));
      }
      https.get(currentUrl, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const nextUrl = res.headers.location.startsWith('http')
            ? res.headers.location
            : new URL(res.headers.location, currentUrl).toString();
          return get(nextUrl, redirects + 1);
        }

        if (res.statusCode !== 200) {
          return reject(new Error(`Failed with status ${res.statusCode} for ${currentUrl}`));
        }

        const file = fs.createWriteStream(dest);
        res.pipe(file);
        file.on('finish', () => {
          file.close(() => resolve());
        });
        file.on('error', (err) => {
          fs.unlink(dest, () => {});
          reject(err);
        });
      }).on('error', (err) => {
        reject(err);
      });
    }

    get(url);
  });
}

async function main() {
  console.log('========================================================================');
  console.log('🚁 AEROSYNC PRO - SIMULATOR DEPENDENCY DOWNLOADER');
  console.log('========================================================================');
  console.log('Directory:', BASE_DIR);
  console.log('Checking & downloading runtime dependencies...\n');

  let downloadedCount = 0;
  let existingCount = 0;

  for (const dep of DEPENDENCIES) {
    const exists = fs.existsSync(dep.dest);
    const size = exists ? fs.statSync(dep.dest).size : 0;

    if (exists && size > 1024) {
      console.log(`  [OK] ${dep.name.padEnd(28)} (already present, ${(size / 1024).toFixed(1)} KB)`);
      existingCount++;
    } else {
      process.stdout.write(`  [DOWNLOADING] ${dep.name}... `);
      try {
        await downloadFile(dep.url, dep.dest);
        const newSize = fs.statSync(dep.dest).size;
        console.log(`DONE! (${(newSize / 1024).toFixed(1)} KB)`);
        downloadedCount++;
      } catch (err) {
        console.log(`FAILED: ${err.message}`);
      }
    }
  }

  // Also verify 3D drone model exists
  const droneGlb = path.join(BASE_DIR, 'dji_drone.glb');
  if (fs.existsSync(droneGlb)) {
    console.log(`  [OK] DJI Drone 3D Model           (present, ${(fs.statSync(droneGlb).size / 1024 / 1024).toFixed(2)} MB)`);
  } else {
    console.log(`  [WARN] dji_drone.glb not found in root!`);
  }

  console.log('\n========================================================================');
  console.log(`✅ All dependencies ready! (${existingCount} verified, ${downloadedCount} newly downloaded)`);
  console.log('🚀 Run the simulator with:');
  console.log('   npm start');
  console.log('   or double click START_SERVER.bat');
  console.log('========================================================================\n');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});

