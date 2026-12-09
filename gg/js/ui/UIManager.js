/**
 * UI Manager for FPV Drone Simulator
 * Controls: Menus, flight mode buttons, camera angle sliders, sound toggles,
 * lighting presets (Day / Sunset / Night), Web Bluetooth pairing,
 * Phone Remote QR Code modal, and Custom Drone File Import.
 */

class UIManager {
  constructor(app) {
    this.app = app;
    this.initElements();
    this.bindEvents();
    this.loadNetworkInfo();
  }

  initElements() {
    this.btnArcade = document.getElementById('btn-mode-arcade');
    this.btnAngle = document.getElementById('btn-mode-angle');
    this.btnAcro = document.getElementById('btn-mode-acro');

    this.btnCamFpv = document.getElementById('btn-cam-fpv');
    this.btnCamChase = document.getElementById('btn-cam-chase');
    
    this.sliderCamAngle = document.getElementById('slider-cam-angle');
    this.valCamAngle = document.getElementById('val-cam-angle');

    // Lighting preset buttons
    this.btnPresetDay = document.getElementById('btn-preset-day');
    this.btnPresetSunset = document.getElementById('btn-preset-sunset');
    this.btnPresetNight = document.getElementById('btn-preset-night');

    // Connection & File buttons
    this.btnBlePc = document.getElementById('btn-ble-pc');
    this.btnDroneFile = document.getElementById('btn-drone-file');
    this.modalDroneFile = document.getElementById('modal-drone-file');
    this.dropZone = document.getElementById('drone-drop-zone');
    this.fileInput = document.getElementById('drone-file-input');
    this.importStatus = document.getElementById('file-import-status');

    this.btnReset = document.getElementById('btn-reset');
    this.btnTurtle = document.getElementById('btn-turtle');
    this.btnSound = document.getElementById('btn-sound');
    this.btnQrCode = document.getElementById('btn-qrcode');
    this.btnHelp = document.getElementById('btn-help');

    this.modalQr = document.getElementById('modal-qr');
    this.modalHelp = document.getElementById('modal-help');
    this.qrContainer = document.getElementById('qrcode-canvas-container');
    this.remoteUrlText = document.getElementById('remote-url-text');

    this.statusBadge = document.getElementById('remote-status-badge');
  }

  bindEvents() {
    // Flight Mode Switcher
    if (this.btnArcade) {
      this.btnArcade.addEventListener('click', () => this.setFlightMode('arcade'));
    }
    if (this.btnAngle) {
      this.btnAngle.addEventListener('click', () => this.setFlightMode('angle'));
    }
    if (this.btnAcro) {
      this.btnAcro.addEventListener('click', () => this.setFlightMode('acro'));
    }

    // Camera Switcher
    if (this.btnCamFpv) {
      this.btnCamFpv.addEventListener('click', () => this.setCameraMode('fpv'));
    }
    if (this.btnCamChase) {
      this.btnCamChase.addEventListener('click', () => this.setCameraMode('chase'));
    }

    // Camera Tilt Slider
    if (this.sliderCamAngle) {
      this.sliderCamAngle.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (this.valCamAngle) this.valCamAngle.innerText = `${val}°`;
        this.app.physics.setCameraAngle(val);
      });
    }

    // Lighting Preset Switcher
    if (this.btnPresetDay) {
      this.btnPresetDay.addEventListener('click', () => this.setLightingPreset('day'));
    }
    if (this.btnPresetSunset) {
      this.btnPresetSunset.addEventListener('click', () => this.setLightingPreset('sunset'));
    }
    if (this.btnPresetNight) {
      this.btnPresetNight.addEventListener('click', () => this.setLightingPreset('night'));
    }

    // Web Bluetooth Trigger on PC
    if (this.btnBlePc) {
      this.btnBlePc.addEventListener('click', () => {
        if (!this.app.bleManager) {
          this.app.bleManager = new BluetoothManager({
            onStateChange: (isConnected, name) => {
              if (isConnected) {
                this.btnBlePc.innerText = `ᛒ ${name || 'CONNECTED'}`;
                this.btnBlePc.classList.add('active');
              } else {
                this.btnBlePc.innerText = 'ᛒ BLUETOOTH';
                this.btnBlePc.classList.remove('active');
              }
            },
            onDataReceived: (bleControls) => {
              if (this.app.inputManager) {
                this.app.inputManager.controls = { ...bleControls };
              }
            },
            onError: (err) => {
              alert('Bluetooth note: ' + err.message);
            }
          });
        }

        if (this.app.bleManager.isConnected) {
          this.app.bleManager.disconnect();
        } else {
          this.app.bleManager.connect().catch(e => console.log(e));
        }
      });
    }

    // Custom Drone File Modal & Drag-and-Drop
    if (this.btnDroneFile) {
      this.btnDroneFile.addEventListener('click', () => {
        this.modalDroneFile.classList.toggle('active');
      });
    }

    if (this.dropZone) {
      this.dropZone.addEventListener('click', () => this.fileInput.click());
      
      this.dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        this.dropZone.classList.add('drag-over');
      });

      this.dropZone.addEventListener('dragleave', () => {
        this.dropZone.classList.remove('drag-over');
      });

      this.dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        this.dropZone.classList.remove('drag-over');
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          this.handleDroneFile(e.dataTransfer.files[0]);
        }
      });

      if (this.fileInput) {
        this.fileInput.addEventListener('change', (e) => {
          if (e.target.files && e.target.files.length > 0) {
            this.handleDroneFile(e.target.files[0]);
          }
        });
      }
    }

    // Action Buttons
    if (this.btnReset) {
      this.btnReset.addEventListener('click', () => this.app.resetDrone());
    }
    if (this.btnTurtle) {
      this.btnTurtle.addEventListener('click', () => this.app.physics.triggerTurtleMode());
    }
    if (this.btnSound) {
      this.btnSound.addEventListener('click', () => {
        this.app.audio.init();
        this.app.audio.resumeAudioContext();
        const isMuted = this.app.audio.toggleMute();
        this.btnSound.innerText = isMuted ? '🔇 Sound OFF' : '🔊 Sound ON';
      });
    }

    // QR Code Modal
    if (this.btnQrCode) {
      this.btnQrCode.addEventListener('click', () => {
        this.modalQr.classList.toggle('active');
      });
    }

    // Help Modal
    if (this.btnHelp) {
      this.btnHelp.addEventListener('click', () => {
        this.modalHelp.classList.toggle('active');
      });
    }

    // Close Modals on click outside or close buttons
    document.querySelectorAll('.modal-close-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.target.closest('.modal-overlay').classList.remove('active');
      });
    });

    // Start Audio on first user interaction
    window.addEventListener('click', () => {
      if (this.app.audio) {
        this.app.audio.init();
        this.app.audio.resumeAudioContext();
      }
    }, { once: true });
  }

  handleDroneFile(file) {
    if (!file) return;
    const reader = new FileReader();

    reader.onload = (e) => {
      const content = e.target.result;
      try {
        if (file.name.endsWith('.json')) {
          const config = JSON.parse(content);
          this.applyDroneConfig(config);
          this.importStatus.innerHTML = `<span style="color:#00ff88">✓ Successfully loaded JSON config for: ${file.name}</span>`;
        } else if (file.name.endsWith('.js')) {
          // Evaluate custom drone script / module
          const customFunc = new Function('physics', 'droneModel', 'app', content);
          customFunc(this.app.physics, this.app.droneModel, this.app);
          this.importStatus.innerHTML = `<span style="color:#00ff88">✓ Successfully executed custom drone script: ${file.name}</span>`;
        } else {
          this.importStatus.innerHTML = `<span style="color:#00e1ff">✓ Imported file (${file.name}, ${(file.size/1024).toFixed(1)} KB) ready!</span>`;
        }
      } catch (err) {
        this.importStatus.innerHTML = `<span style="color:#ff3366">✗ Error parsing file: ${err.message}</span>`;
      }
    };

    reader.readAsText(file);
  }

  applyDroneConfig(config) {
    if (!config || !this.app.physics) return;

    if (config.mass) this.app.physics.mass = config.mass;
    if (config.maxThrust) this.app.physics.maxThrust = config.maxThrust;
    if (config.rates) Object.assign(this.app.physics.rates, config.rates);
    if (config.cameraAngle !== undefined) this.app.physics.setCameraAngle(config.cameraAngle);
    if (config.flightMode) this.setFlightMode(config.flightMode);
  }

  setLightingPreset(preset) {
    if (this.app.environment) {
      this.app.environment.setLightingPreset(preset);
    }

    [this.btnPresetDay, this.btnPresetSunset, this.btnPresetNight].forEach(btn => {
      if (btn) btn.classList.remove('active');
    });

    if (preset === 'day' && this.btnPresetDay) this.btnPresetDay.classList.add('active');
    if (preset === 'sunset' && this.btnPresetSunset) this.btnPresetSunset.classList.add('active');
    if (preset === 'night' && this.btnPresetNight) this.btnPresetNight.classList.add('active');
  }

  setFlightMode(mode) {
    this.app.physics.setFlightMode(mode);

    [this.btnArcade, this.btnAngle, this.btnAcro].forEach(btn => {
      if (btn) btn.classList.remove('active');
    });

    if (mode === 'arcade' && this.btnArcade) this.btnArcade.classList.add('active');
    if (mode === 'angle' && this.btnAngle) this.btnAngle.classList.add('active');
    if (mode === 'acro' && this.btnAcro) this.btnAcro.classList.add('active');
  }

  setCameraMode(mode) {
    this.app.cameraMode = mode;
    if (this.btnCamFpv) this.btnCamFpv.classList.toggle('active', mode === 'fpv');
    if (this.btnCamChase) this.btnCamChase.classList.toggle('active', mode === 'chase');
  }

  updateRemoteStatus(statusText, isConnected) {
    if (this.statusBadge) {
      this.statusBadge.innerText = statusText;
      this.statusBadge.className = isConnected ? 'status-badge online' : 'status-badge offline';
    }
  }

  async loadNetworkInfo() {
    try {
      const res = await fetch('/api/network-info');
      if (res.ok) {
        const info = await res.json();
        const isLive = window.location.protocol === 'https:' ||
          (!['localhost', '127.0.0.1'].includes(window.location.hostname));
        const remoteUrl = isLive
          ? `${window.location.origin}/controller.html?pin=${info.activePin || ''}`
          : (info.remoteUrl || `${window.location.origin}/controller.html`);
        
        if (this.remoteUrlText) {
          this.remoteUrlText.innerHTML = `<a href="${remoteUrl}" target="_blank">${remoteUrl}</a>`;
        }

        if (window.QRCode && this.qrContainer) {
          this.qrContainer.innerHTML = '';
          new QRCode(this.qrContainer, {
            text: remoteUrl,
            width: 180,
            height: 180,
            colorDark: '#000000',
            colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.M
          });
        }
      }
    } catch (e) {
      console.warn('Could not load network info:', e);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = UIManager;
} else if (typeof window !== 'undefined') {
  window.UIManager = UIManager;
}
