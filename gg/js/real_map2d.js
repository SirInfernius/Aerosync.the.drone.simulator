/**
 * real_map2d.js - Interactive 2D Map with Live Place Naming from Net
 * Powered by Leaflet.js and CartoDB Voyager / OpenStreetMap raster tiles.
 * Displays all street names, avenue labels, neighborhoods, building footprints,
 * parks, rivers, and landmarks worldwide, synchronized in real-time with the 3D drone.
 */

class RealMap2D {
  constructor(containerId = 'map2d-container') {
    this.containerId = containerId;
    this.map = null;
    this.marker = null;
    this.coneMarker = null;
    this.landmarkLayer = null;
    this.isExpanded = false;
    this.followMode = true;

    // Tile Layers with rich worldwide place naming
    this.layers = {
      voyager: null,
      osm: null,
      satellite: null,
      labels: null
    };
    this.radarLayer = null;
    this.activeLayerName = 'satellite';

    // Current state (Default: Singapore Marina Bay Sands)
    this.currentLon = 103.8585;
    this.currentLat = 1.2840;
    this.currentHeading = 0;
    this.currentCity = null;

    // Callback when user clicks on 2D map to fast-travel
    this.onLocationSelect = null;

    this.init();
  }

  init() {
    if (this.map) return; // Already initialized

    if (typeof L === 'undefined') {
      console.warn('[RealMap2D] Leaflet.js library loading, polling...');
      let attempts = 0;
      const checkL = setInterval(() => {
        attempts++;
        if (typeof L !== 'undefined') {
          clearInterval(checkL);
          this.init();
        } else if (attempts > 50) {
          clearInterval(checkL);
          console.error('[RealMap2D] Leaflet.js failed to load after 5 seconds.');
        }
      }, 100);
      return;
    }

    const container = document.getElementById(this.containerId);
    if (!container) {
      console.warn(`[RealMap2D] Container #${this.containerId} not found.`);
      return;
    }

    // Initialize Leaflet Map with smooth zoom & pan
    this.map = L.map(this.containerId, {
      center: [this.currentLat, this.currentLon],
      zoom: 16,
      zoomControl: false,
      attributionControl: false
    });

    // 1. CartoDB Voyager: High-definition street & place names (English & local labels)
    this.layers.voyager = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      subdomains: 'abcd',
      crossOrigin: true
    });

    // 2. OpenStreetMap Standard
    this.layers.osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      crossOrigin: true
    });

    // 3. Esri Satellite Imagery with Carto Place Labels overlay
    this.layers.satellite = L.layerGroup([
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        crossOrigin: true
      }),
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        subdomains: 'abcd',
        crossOrigin: true
      })
    ]);

    // Add default layer: High-Resolution Satellite with place labels
    this.layers.satellite.addTo(this.map);

    // Layer group for city landmark markers & missions
    this.landmarkLayer = L.layerGroup().addTo(this.map);
    this.missionLayer = L.layerGroup().addTo(this.map);

    // Dynamic flight breadcrumb trail
    this.trailCoords = [];
    this.flightTrail = L.polyline([], {
      color: '#00f2fe',
      weight: 3,
      opacity: 0.85,
      dashArray: '3, 6'
    }).addTo(this.map);

    // Active mission guide route polyline
    this.missionGuideLine = L.polyline([], {
      color: '#fbbf24',
      weight: 2.5,
      opacity: 0.9,
      dashArray: '6, 8'
    }).addTo(this.map);

    // Create custom pulsating Drone GPS Marker with Heading Cone
    this.createDroneMarker();

    // Map Click Listener for Fast-Travel / Location Inspection
    this.map.on('click', (e) => {
      const lat = e.latlng.lat;
      const lon = e.latlng.lng;
      if (this.onLocationSelect) {
        this.onLocationSelect(lon, lat);
      }
    });

    // When user drags map, temporarily detach follow mode
    this.map.on('dragstart', () => {
      this.followMode = false;
      const btn = document.getElementById('map2d-btn-center');
      if (btn) btn.classList.remove('active');
    });

    console.log('✅ [RealMap2D] 2D Live Place Names Map initialized with CartoDB Voyager & OSM tiles!');
  }

  createDroneMarker() {
    if (!this.map) return;
    // Custom SVG Drone Icon with Heading Arrow & Radar Pulse
    const droneSvg = `
      <div class="map2d-drone-pin">
        <div class="map2d-heading-beam" id="map2d-heading-beam"></div>
        <div class="map2d-pulse-ring"></div>
        <div class="map2d-drone-body">
          <svg viewBox="0 0 40 40" width="34" height="34">
            <circle cx="20" cy="20" r="6" fill="#00f2fe" stroke="#ffffff" stroke-width="2"/>
            <line x1="8" y1="8" x2="32" y2="32" stroke="#00f2fe" stroke-width="2.5"/>
            <line x1="8" y1="32" x2="32" y2="8" stroke="#00f2fe" stroke-width="2.5"/>
            <circle cx="8" cy="8" r="4.5" fill="#00ff88" stroke="#ffffff" stroke-width="1"/>
            <circle cx="32" cy="8" r="4.5" fill="#00ff88" stroke="#ffffff" stroke-width="1"/>
            <circle cx="8" cy="32" r="4.5" fill="#ff0044" stroke="#ffffff" stroke-width="1"/>
            <circle cx="32" cy="32" r="4.5" fill="#ff0044" stroke="#ffffff" stroke-width="1"/>
            <polygon points="20,2 25,12 15,12" fill="#00ff88" stroke="#ffffff" stroke-width="1"/>
          </svg>
        </div>
      </div>
    `;

    const customIcon = L.divIcon({
      className: 'map2d-marker-wrap',
      html: droneSvg,
      iconSize: [44, 44],
      iconAnchor: [22, 22]
    });

    if (this.marker) {
      try { this.marker.remove(); } catch (_) {}
    }

    this.marker = L.marker([this.currentLat, this.currentLon], {
      icon: customIcon,
      zIndexOffset: 1000
    }).addTo(this.map);
  }

  /**
   * Update Drone position on 2D map in real-time
   */
  updatePosition(lon, lat, headingDeg = 0, altitudeM = 0, activeTarget = null) {
    if (!this.map) return;
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;

    if (!this.marker) {
      this.createDroneMarker();
      if (!this.marker) return;
    }

    this.currentLon = lon;
    this.currentLat = lat;
    this.currentHeading = headingDeg;

    // Update marker coordinates
    this.marker.setLatLng([lat, lon]);

    // Update flight breadcrumb trail (sample every 15m)
    if (!this.lastTrailPos || Math.hypot(lat - this.lastTrailPos[0], lon - this.lastTrailPos[1]) > 0.00015) {
      this.lastTrailPos = [lat, lon];
      this.trailCoords.push([lat, lon]);
      if (this.trailCoords.length > 250) this.trailCoords.shift();
      if (this.flightTrail) this.flightTrail.setLatLngs(this.trailCoords);
    }

    // Update guide line to active mission target
    if (activeTarget && activeTarget.lat && activeTarget.lon) {
      if (this.missionGuideLine) {
        this.missionGuideLine.setLatLngs([[lat, lon], [activeTarget.lat, activeTarget.lon]]);
      }
    } else if (this.missionGuideLine) {
      this.missionGuideLine.setLatLngs([]);
    }

    // Rotate heading beam
    const beam = document.getElementById('map2d-heading-beam');
    if (beam) {
      beam.style.transform = `rotate(${headingDeg}deg)`;
    }

    // Auto-pan if follow mode is active
    if (this.followMode) {
      this.map.panTo([lat, lon], { animate: false });
    }

    // Update place name coordinates in HUD
    const coordsEl = document.getElementById('map2d-coords-txt');
    if (coordsEl) {
      coordsEl.innerText = `${lat.toFixed(4)}°, ${lon.toFixed(4)}° • ${altitudeM.toFixed(1)}m`;
    }
  }

  /**
   * Fly 2D Map to new city and populate landmark place pins & mission guide
   */
  setCity(city) {
    if (!city) return;
    this.currentCity = city;
    this.currentLon = city.lon;
    this.currentLat = city.lat;
    this.followMode = true;
    this.trailCoords = [];

    if (this.map) {
      try {
        this.map.setView([city.lat, city.lon], 16);
      } catch (err) {
        console.warn('[RealMap2D] setView error handled:', err);
      }

      // Populate Landmark Place Markers & Mission Guides on 2D Map
      this.updateLandmarks(city);
    }

    // Update Place Name Label
    const placeBadge = document.getElementById('map2d-place-label');
    if (placeBadge) {
      placeBadge.innerText = `📍 ${city.name.toUpperCase()}`;
    }
  }

  updateLandmarks(city) {
    if (!this.landmarkLayer) return;
    this.landmarkLayer.clearLayers();
    if (this.missionLayer) this.missionLayer.clearLayers();

    // 1. Helipad Home Base
    const homeIcon = L.divIcon({
      className: 'map2d-landmark-pin',
      html: `<div style="background:#10b981; border:2px solid #fff; border-radius:50%; width:18px; height:18px; display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:bold; color:#000; box-shadow:0 0 10px #10b981;">H</div><span class="landmark-name" style="color:#10b981;">HELIPAD ALPHA (HOME)</span>`,
      iconSize: [160, 24],
      iconAnchor: [9, 12]
    });
    const homeMarker = L.marker([city.lat, city.lon], { icon: homeIcon }).addTo(this.landmarkLayer);
    homeMarker.bindPopup(`<b>🏠 HELIPAD ALPHA (BASE)</b><br><small>Safe Recovery & Touchdown Zone</small><br><b>Target:</b> 0.0m Ground Altitude`);

    // 2. City Landmarks & Inspection Waypoints
    if (city.landmarks && Array.isArray(city.landmarks)) {
      city.landmarks.forEach((name, idx) => {
        const angle = (idx / city.landmarks.length) * Math.PI * 2;
        const dist = 0.0035 + (idx % 3) * 0.0015; // 380m to 650m
        const lLat = city.lat + Math.sin(angle) * dist * 0.8;
        const lLon = city.lon + Math.cos(angle) * dist;
        const targetAlt = 35 + (idx * 25) % 90;

        const pinIcon = L.divIcon({
          className: 'map2d-landmark-pin',
          html: `<div class="landmark-dot" style="background:#00f2fe; box-shadow:0 0 8px #00f2fe;"></div><span class="landmark-name">🎯 ${name}</span>`,
          iconSize: [160, 24],
          iconAnchor: [6, 12]
        });

        const landmarkMarker = L.marker([lLat, lLon], { icon: pinIcon }).addTo(this.landmarkLayer);
        landmarkMarker.bindPopup(`
          <div style="font-family:Arial,sans-serif; min-width:180px;">
            <b style="color:#00f2fe; font-size:12px;">🎯 MISSION ${idx + 1}: ${name}</b><br>
            <div style="font-size:10px; margin:4px 0; color:#334155;">
              <b>Target Altitude:</b> ${targetAlt}m AGL<br>
              <b>Objective:</b> Fly through glowing aerial gate & capture high-res photo.
            </div>
            <button style="margin-top:4px; padding:4px 8px; background:#0284c7; color:#fff; border:0; border-radius:4px; font-size:10px; cursor:pointer;" onclick="if(window.launchMissionDirect) window.launchMissionDirect(${idx})">FLY HERE ➔</button>
          </div>
        `);
      });
    }
  }

  recenter() {
    this.followMode = true;
    if (this.map) {
      this.map.setView([this.currentLat, this.currentLon], 16);
    }
    const btn = document.getElementById('map2d-btn-center');
    if (btn) btn.classList.add('active');
  }

  zoomIn() {
    if (this.map) this.map.zoomIn();
  }

  zoomOut() {
    if (this.map) this.map.zoomOut();
  }

  setLayer(layerName) {
    if (!this.map || !this.layers[layerName]) return;

    // Remove all base layers
    Object.values(this.layers).forEach(layer => {
      if (layer && this.map.hasLayer(layer)) {
        this.map.removeLayer(layer);
      }
    });

    // Add selected layer
    this.layers[layerName].addTo(this.map);
    this.activeLayerName = layerName;

    // Toggle active state on header buttons
    ['voyager', 'sat', 'osm'].forEach(n => {
      const b = document.getElementById(`map2d-btn-${n}`);
      if (b) b.classList.toggle('active', (n === 'sat' && layerName === 'satellite') || (n === layerName));
    });

    // Ensure landmark layer and marker stay on top
    if (this.landmarkLayer) this.landmarkLayer.bringToFront();
    if (this.marker) this.marker.setZIndexOffset(1000);
  }

  /**
   * Toggle Live Weather Precipitation Radar Overlay on 2D Net Map
   */
  toggleRadar() {
    if (!this.map) return;
    if (this.radarLayer && this.map.hasLayer(this.radarLayer)) {
      this.map.removeLayer(this.radarLayer);
      const btn = document.getElementById('map2d-btn-radar');
      if (btn) btn.classList.remove('active');
    } else {
      if (!this.radarLayer) {
        // High-definition RainViewer real-time global weather radar precipitation layer
        this.radarLayer = L.tileLayer('https://tilecache.rainviewer.com/v2/radar/nowcast_5/256/{z}/{x}/{y}/2/1_1.png', {
          maxZoom: 18,
          opacity: 0.70,
          zIndex: 600,
          crossOrigin: true
        });
      }
      this.radarLayer.addTo(this.map);
      const btn = document.getElementById('map2d-btn-radar');
      if (btn) btn.classList.add('active');
      if (this.landmarkLayer) this.landmarkLayer.bringToFront();
      if (this.marker) this.marker.setZIndexOffset(1000);
    }
  }

  toggleExpand() {
    this.isExpanded = !this.isExpanded;
    const widget = document.getElementById('map2d-widget');
    const expandBtn = document.getElementById('map2d-btn-expand');

    if (widget) {
      widget.classList.toggle('expanded', this.isExpanded);
    }
    if (expandBtn) {
      expandBtn.innerHTML = this.isExpanded ? '🗗' : '⛶';
      expandBtn.title = this.isExpanded ? 'Collapse 2D Map' : 'Expand Full 2D Tactical Map';
    }

    // Invalidate map size so Leaflet recalculates dimensions smoothly
    setTimeout(() => {
      if (this.map) this.map.invalidateSize();
    }, 320);
  }

  toggleVisibility(show) {
    const widget = document.getElementById('map2d-widget');
    if (widget) {
      widget.style.display = show ? 'flex' : 'none';
      if (show && this.map) {
        setTimeout(() => this.map.invalidateSize(), 100);
      }
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RealMap2D;
} else if (typeof window !== 'undefined') {
  window.RealMap2D = RealMap2D;
}
