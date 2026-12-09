/**
 * real_ui.js - First Page State/City Search Portal & In-Game Telemetry HUD
 * Supports:
 * - Real-world State & City search bar with live geocoding
 * - Cascading State / Region and City dropdowns
 * - City cards grid with landmark previews
 * - Exploration mode toggle (Human Explorer vs Flight Take-Off)
 * - In-game telemetry HUD, minimap, and solid building collision banner
 */

class RealUIManager {
  constructor(app) {
    this.app = app;
    this.selectedCity = REAL_CITY_DATABASE[0];
    this.selectedMode = 'person'; // 'person' or 'drone'

    // DOM Elements
    this.startScreen = document.getElementById('start-screen');
    this.inGameHUD = document.getElementById('in-game-hud');
    this.searchInput = document.getElementById('city-search-input');
    this.searchSuggestions = document.getElementById('search-suggestions');
    this.stateSelect = document.getElementById('state-select');
    this.citySelect = document.getElementById('city-select');
    this.cityCardsGrid = document.getElementById('city-cards-grid');
    this.stateFilterPills = document.getElementById('state-filter-pills');
    this.launchBtn = document.getElementById('launch-city-btn');

    // In-Game HUD Elements
    this.hudCityName = document.getElementById('hud-city-name');
    this.hudModeBadge = document.getElementById('hud-mode-badge');
    this.hudAltitude = document.getElementById('hud-altitude');
    this.hudSpeed = document.getElementById('hud-speed');
    this.hudCoords = document.getElementById('hud-coords');
    this.hudSurface = document.getElementById('hud-surface');
    this.collisionBanner = document.getElementById('collision-banner');

    this.bannerTimeout = null;

    this.init();
  }

  init() {
    this.populateStateDropdown();
    this.populateStateFilterPills();
    this.renderCityCards(REAL_CITY_DATABASE);
    this.setupEventListeners();
  }

  populateStateDropdown() {
    if (!this.stateSelect) return;
    this.stateSelect.innerHTML = '<option value="all">🌍 All States & Regions</option>';
    const states = getAvailableStates();
    states.forEach(st => {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st;
      this.stateSelect.appendChild(opt);
    });
  }

  populateCityDropdown(stateName) {
    if (!this.citySelect) return;
    this.citySelect.innerHTML = '';
    const cities = getCitiesByState(stateName);
    cities.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.name} (${c.state})`;
      if (c.id === this.selectedCity.id) opt.selected = true;
      this.citySelect.appendChild(opt);
    });
  }

  populateStateFilterPills() {
    if (!this.stateFilterPills) return;
    const popular = ['All', 'New York', 'California', 'Texas', 'Florida', 'Illinois', 'Washington', 'Nevada', 'Tokyo', 'France', 'United Kingdom', 'United Arab Emirates'];
    this.stateFilterPills.innerHTML = '';

    popular.forEach(st => {
      const pill = document.createElement('button');
      pill.className = 'state-pill' + (st === 'All' ? ' active' : '');
      pill.textContent = st;
      pill.addEventListener('click', () => {
        document.querySelectorAll('.state-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');

        if (st === 'All') {
          if (this.stateSelect) this.stateSelect.value = 'all';
          this.renderCityCards(REAL_CITY_DATABASE);
          this.populateCityDropdown('all');
        } else {
          if (this.stateSelect) this.stateSelect.value = st;
          const filtered = REAL_CITY_DATABASE.filter(c => c.state.toLowerCase() === st.toLowerCase() || c.country.toLowerCase() === st.toLowerCase());
          this.renderCityCards(filtered);
          this.populateCityDropdown(st);
        }
      });
      this.stateFilterPills.appendChild(pill);
    });
  }

  renderCityCards(cities) {
    if (!this.cityCardsGrid) return;
    this.cityCardsGrid.innerHTML = '';

    if (cities.length === 0) {
      this.cityCardsGrid.innerHTML = `
        <div class="empty-search-box">
          <h3>No matching pre-indexed city</h3>
          <p>You can search ANY real city or state on Earth using the live geocoder!</p>
          <button id="geocode-search-btn" class="custom-spawn-btn">🌐 Live Geocode & Fly to Real City</button>
        </div>
      `;
      const btn = document.getElementById('geocode-search-btn');
      if (btn) {
        btn.addEventListener('click', async () => {
          btn.textContent = '⏳ Geocoding real city coordinates...';
          const q = this.searchInput.value.trim() || 'Rome, Italy';
          const found = await geocodeAddress(q);
          if (found) {
            this.selectCity(found);
            this.launchCity();
          } else {
            btn.textContent = '❌ Address not found. Try another city!';
          }
        });
      }
      return;
    }

    cities.forEach(city => {
      const card = document.createElement('div');
      card.className = 'city-card' + (city.id === this.selectedCity.id ? ' active' : '');
      card.dataset.cityId = city.id;

      card.innerHTML = `
        <div class="card-header">
          <span class="card-icon">${city.icon || '🏙️'}</span>
          <span class="card-badge">${city.badge || 'Real City'}</span>
        </div>
        <h3 class="card-title">${city.name}</h3>
        <div class="card-subtitle">${city.state}, ${city.country}</div>
        <p class="card-tagline">"${city.tagline}"</p>
        <div class="card-stats">
          <div class="stat-pill">📍 [${city.lon.toFixed(2)}, ${city.lat.toFixed(2)}]</div>
          <div class="stat-pill">🚁 Solid Launchpad</div>
          <div class="stat-pill">🧱 Google 3D Tiles</div>
        </div>
        <button class="card-select-btn">${city.id === this.selectedCity.id ? '✓ SELECTED' : 'CHOOSE CITY'}</button>
      `;

      card.addEventListener('click', () => {
        this.selectCity(city);
      });

      this.cityCardsGrid.appendChild(card);
    });
  }

  selectCity(city) {
    this.selectedCity = city;
    document.querySelectorAll('.city-card').forEach(c => {
      const isCurrent = c.dataset.cityId === city.id;
      c.classList.toggle('active', isCurrent);
      const btn = c.querySelector('.card-select-btn');
      if (btn) btn.textContent = isCurrent ? '✓ SELECTED' : 'CHOOSE CITY';
    });

    if (this.citySelect) this.citySelect.value = city.id;
    if (this.stateSelect && city.state) this.stateSelect.value = city.state;
  }

  setupEventListeners() {
    // Search Bar Input
    if (this.searchInput) {
      this.searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        const results = searchRealCities(query);
        this.renderCityCards(results);
        this.renderSuggestions(query, results);
      });

      // Press Enter to geocode unlisted city
      this.searchInput.addEventListener('keydown', async (e) => {
        if (e.key === 'Enter') {
          const query = this.searchInput.value.trim();
          const results = searchRealCities(query);
          if (results.length > 0) {
            this.selectCity(results[0]);
            this.launchCity();
          } else {
            const geocoded = await geocodeAddress(query);
            if (geocoded) {
              this.selectCity(geocoded);
              this.launchCity();
            }
          }
        }
      });
    }

    // State Dropdown
    if (this.stateSelect) {
      this.stateSelect.addEventListener('change', (e) => {
        const stateVal = e.target.value;
        const filtered = getCitiesByState(stateVal);
        this.renderCityCards(filtered);
        this.populateCityDropdown(stateVal);
        if (filtered.length > 0) {
          this.selectCity(filtered[0]);
        }
      });
    }

    // City Dropdown
    if (this.citySelect) {
      this.citySelect.addEventListener('change', (e) => {
        const cityId = e.target.value;
        const found = REAL_CITY_DATABASE.find(c => c.id === cityId);
        if (found) this.selectCity(found);
      });
    }

    // Mode Selector Buttons
    const modePersonBtn = document.getElementById('mode-person-btn');
    const modeDroneBtn = document.getElementById('mode-drone-btn');

    if (modePersonBtn && modeDroneBtn) {
      modePersonBtn.addEventListener('click', () => {
        this.selectedMode = 'person';
        modePersonBtn.classList.add('active');
        modeDroneBtn.classList.remove('active');
      });

      modeDroneBtn.addEventListener('click', () => {
        this.selectedMode = 'drone';
        modeDroneBtn.classList.add('active');
        modePersonBtn.classList.remove('active');
      });
    }

    // Primary Launch Button
    if (this.launchBtn) {
      this.launchBtn.addEventListener('click', () => {
        this.launchCity();
      });
    }

    // In-game HUD Buttons
    const hudChangeCityBtn = document.getElementById('hud-change-city-btn');
    if (hudChangeCityBtn) {
      hudChangeCityBtn.addEventListener('click', () => {
        this.showStartScreen();
      });
    }

    const hudModeToggleBtn = document.getElementById('hud-mode-toggle-btn');
    if (hudModeToggleBtn) {
      hudModeToggleBtn.addEventListener('click', () => {
        this.app.toggleMode();
      });
    }

    const hudResetBtn = document.getElementById('hud-reset-btn');
    if (hudResetBtn) {
      hudResetBtn.addEventListener('click', () => {
        this.app.resetPlayer();
      });
    }

    const hudViewBtn = document.getElementById('hud-view-btn');
    if (hudViewBtn) {
      hudViewBtn.addEventListener('click', () => {
        if (this.app.activeMode === 'drone' && this.app.droneController) {
          this.app.droneController.cycleCameraView();
        } else if (this.app.characterController) {
          this.app.characterController.toggleCameraView();
        }
      });
    }

    // HUD RTH (Return to Home) Button
    const hudRthBtn = document.getElementById('hud-rth-btn');
    if (hudRthBtn) {
      hudRthBtn.addEventListener('click', () => {
        if (this.app.droneController) {
          this.app.droneController.toggleRTH();
        }
      });
    }

    // Flight Mode Pills in HUD
    ['normal', 'sport', 'cinematic'].forEach(mode => {
      const pill = document.getElementById(`mode-pill-${mode}`);
      if (pill) {
        pill.addEventListener('click', () => {
          if (this.app.droneController) {
            this.app.droneController.setFlightMode(mode);
            this.updateFlightModePills(mode);
          }
        });
      }
    });

    // 2D Map Widget Controls
    const mapVoyagerBtn = document.getElementById('map2d-btn-voyager');
    const mapSatBtn = document.getElementById('map2d-btn-sat');
    const mapOsmBtn = document.getElementById('map2d-btn-osm');
    const mapZinBtn = document.getElementById('map2d-btn-zin');
    const mapZoutBtn = document.getElementById('map2d-btn-zout');
    const mapCenterBtn = document.getElementById('map2d-btn-center');
    const mapExpandBtn = document.getElementById('map2d-btn-expand');

    if (mapVoyagerBtn) {
      mapVoyagerBtn.addEventListener('click', () => {
        if (this.app.map2d) this.app.map2d.setLayer('voyager');
        this.updateMapLayerButtons('voyager');
      });
    }
    if (mapSatBtn) {
      mapSatBtn.addEventListener('click', () => {
        if (this.app.map2d) this.app.map2d.setLayer('satellite');
        this.updateMapLayerButtons('satellite');
      });
    }
    if (mapOsmBtn) {
      mapOsmBtn.addEventListener('click', () => {
        if (this.app.map2d) this.app.map2d.setLayer('osm');
        this.updateMapLayerButtons('osm');
      });
    }
    if (mapZinBtn) {
      mapZinBtn.addEventListener('click', () => {
        if (this.app.map2d) this.app.map2d.zoomIn();
      });
    }
    if (mapZoutBtn) {
      mapZoutBtn.addEventListener('click', () => {
        if (this.app.map2d) this.app.map2d.zoomOut();
      });
    }
    if (mapCenterBtn) {
      mapCenterBtn.addEventListener('click', () => {
        if (this.app.map2d) this.app.map2d.recenter();
      });
    }
    if (mapExpandBtn) {
      mapExpandBtn.addEventListener('click', () => {
        if (this.app.map2d) this.app.map2d.toggleExpand();
      });
    }

    // Initialize Virtual Joysticks
    this.initVirtualJoysticks();

    // Global Key 'M' for Map Search
    window.addEventListener('keydown', (e) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (e.code === 'KeyM') {
        if (this.startScreen.style.display === 'none') {
          this.showStartScreen();
        } else {
          this.launchCity();
        }
      }
    });
  }

  renderSuggestions(query, results) {
    if (!this.searchSuggestions) return;
    if (!query || results.length === 0) {
      this.searchSuggestions.style.display = 'none';
      return;
    }

    this.searchSuggestions.innerHTML = '';
    const topMatches = results.slice(0, 5);

    topMatches.forEach(city => {
      const item = document.createElement('div');
      item.className = 'suggestion-item';
      item.innerHTML = `<span>${city.icon || '🏙️'} <strong>${city.name}</strong></span> <small>${city.state}, ${city.country}</small>`;
      item.addEventListener('click', () => {
        this.selectCity(city);
        this.searchInput.value = city.name;
        this.searchSuggestions.style.display = 'none';
      });
      this.searchSuggestions.appendChild(item);
    });

    this.searchSuggestions.style.display = 'block';
  }

  launchCity() {
    if (this.searchSuggestions) this.searchSuggestions.style.display = 'none';
    if (this.startScreen) this.startScreen.style.display = 'none';
    if (this.inGameHUD) this.inGameHUD.style.display = 'flex';

    if (this.hudCityName) {
      this.hudCityName.innerHTML = `📍 ${this.selectedCity.name.toUpperCase()} <small>(${this.selectedCity.state})</small>`;
    }

    this.app.loadCity(this.selectedCity, this.selectedMode);
  }

  showStartScreen() {
    if (this.startScreen) this.startScreen.style.display = 'flex';
    if (this.inGameHUD) this.inGameHUD.style.display = 'none';
    if (this.app.audio) this.app.audio.stopDroneSound();
  }

  triggerCollisionAlert(data) {
    if (!this.collisionBanner) return;
    this.collisionBanner.innerHTML = `💥 <strong>SOLID HIT!</strong> BUMPED INTO 3D BUILDING — PENETRATION PREVENTED`;
    this.collisionBanner.classList.add('active');

    if (this.bannerTimeout) clearTimeout(this.bannerTimeout);
    this.bannerTimeout = setTimeout(() => {
      this.collisionBanner.classList.remove('active');
    }, 1800);
  }

  updateFlightModePills(activeMode) {
    ['normal', 'sport', 'cinematic'].forEach(mode => {
      const pill = document.getElementById(`mode-pill-${mode}`);
      if (pill) {
        pill.classList.toggle('active', mode === activeMode);
      }
    });
  }

  updateMapLayerButtons(activeLayer) {
    const layers = ['voyager', 'sat', 'osm'];
    layers.forEach(l => {
      const btn = document.getElementById(`map2d-btn-${l}`);
      if (btn) {
        btn.classList.toggle('active', l === activeLayer || (l === 'sat' && activeLayer === 'satellite'));
      }
    });
  }

  initVirtualJoysticks() {
    const stickLeft = document.getElementById('stick-thumb-left');
    const baseLeft = document.getElementById('stick-base-left');
    const stickRight = document.getElementById('stick-thumb-right');
    const baseRight = document.getElementById('stick-base-right');

    const handleStick = (base, thumb, onMove, onRelease) => {
      if (!base || !thumb) return;
      let active = false;
      let startX = 0, startY = 0;
      const maxRadius = 45;

      const pointerDown = (e) => {
        active = true;
        const rect = base.getBoundingClientRect();
        startX = rect.left + rect.width / 2;
        startY = rect.top + rect.height / 2;
        move(e);
      };

      const move = (e) => {
        if (!active) return;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const dx = clientX - startX;
        const dy = clientY - startY;
        const dist = Math.hypot(dx, dy);
        const clampedDist = Math.min(dist, maxRadius);
        const angle = Math.atan2(dy, dx);
        const nx = (Math.cos(angle) * clampedDist);
        const ny = (Math.sin(angle) * clampedDist);

        thumb.style.transform = `translate(${nx}px, ${ny}px)`;
        onMove(nx / maxRadius, ny / maxRadius);
      };

      const pointerUp = () => {
        if (!active) return;
        active = false;
        thumb.style.transform = 'translate(0px, 0px)';
        onRelease();
      };

      base.addEventListener('mousedown', pointerDown);
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', pointerUp);

      base.addEventListener('touchstart', pointerDown, { passive: true });
      window.addEventListener('touchmove', move, { passive: true });
      window.addEventListener('touchend', pointerUp, { passive: true });
    };

    let leftX = 0, leftY = 0;
    let rightX = 0, rightY = 0;

    handleStick(baseLeft, stickLeft, (x, y) => {
      // Left Stick: Throttle (Y, up = positive) & Yaw (X, right = positive)
      leftX = x;
      leftY = -y; // Invert so dragging up increases throttle
      if (this.app.droneController) {
        this.app.droneController.setStickInput(0.5 + leftY * 0.5, leftX, -rightY, rightX);
      }
    }, () => {
      leftX = 0; leftY = 0;
      if (this.app.droneController) {
        this.app.droneController.setStickInput(0.5, 0, -rightY, rightX);
      }
    });

    handleStick(baseRight, stickRight, (x, y) => {
      // Right Stick: Pitch (Y, forward = positive) & Roll (X, right = positive)
      rightX = x;
      rightY = -y;
      if (this.app.droneController) {
        this.app.droneController.setStickInput(0.5 + leftY * 0.5, leftX, -rightY, rightX);
      }
    }, () => {
      rightX = 0; rightY = 0;
      if (this.app.droneController) {
        this.app.droneController.setStickInput(0.5 + leftY * 0.5, leftX, 0, 0);
      }
    });
  }

  updateHUD(telemetry) {
    if (this.hudAltitude) {
      this.hudAltitude.textContent = `${telemetry.altitude.toFixed(1)} m`;
    }
    if (this.hudSpeed) {
      this.hudSpeed.textContent = `${(telemetry.speed * 3.6).toFixed(1)} km/h`;
    }
    if (this.hudModeBadge) {
      if (telemetry.mode === 'person') {
        this.hudModeBadge.innerHTML = '🚶 HUMAN EXPLORER <small>(SOLID GROUND)</small>';
        this.hudModeBadge.className = 'badge-person';
      } else {
        const modeName = (telemetry.flightMode || 'NORMAL').toUpperCase();
        this.hudModeBadge.innerHTML = `🚁 DRONE [${modeName}] <small>(6-DoF TAKEOFF)</small>`;
        this.hudModeBadge.className = 'badge-drone';
      }
    }
    if (this.hudSurface) {
      this.hudSurface.textContent = telemetry.isRoof ? 'SOLID ROOFTOP' : 'SOLID GROUND';
    }
    if (this.hudCoords && telemetry.carto) {
      this.hudCoords.textContent = `${Cesium.Math.toDegrees(telemetry.carto.longitude).toFixed(4)}°, ${Cesium.Math.toDegrees(telemetry.carto.latitude).toFixed(4)}°`;
    }

    // Gimbal Angle Display
    const hudGimbal = document.getElementById('hud-gimbal');
    if (hudGimbal && telemetry.gimbalPitch !== undefined) {
      hudGimbal.textContent = `${Math.round(telemetry.gimbalPitch)}°`;
    }

    // Camera View Display
    const hudCamView = document.getElementById('hud-cam-view');
    if (hudCamView && telemetry.cameraView) {
      hudCamView.textContent = telemetry.cameraView.toUpperCase();
    }

    // Return to Home Indicator
    const rthBtn = document.getElementById('hud-rth-btn');
    if (rthBtn) {
      rthBtn.classList.toggle('rth-pulsing', !!telemetry.rthActive);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RealUIManager;
} else if (typeof window !== 'undefined') {
  window.RealUIManager = RealUIManager;
}
