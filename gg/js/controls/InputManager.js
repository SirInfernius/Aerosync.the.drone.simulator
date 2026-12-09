/**
 * InputManager.js - Unified Multi-Device Flight Controller Processor
 * Supports:
 *  1. Keyboard Controls (WASD, Q/E, Arrows, Space, F, M, C, V, H, R, T)
 *  2. Smartphone Remote Sync (WebSocket, WebRTC, HTTP fallback)
 *  3. Physical Hardware Gamepads & Bluetooth Remotes (e.g. Model SZ-A1008, Xbox, PS4, FPV Radios)
 */
class InputManager {
  constructor(options = {}) {
    this.physics = options.physics;
    this.remoteSync = options.remoteSync;

    // Active Consolidated Flight Control Output
    this.controls = {
      throttle: 0.5,
      yaw: 0.0,
      pitch: 0.0,
      roll: 0.0
    };

    // Remote input state from phone
    this.remoteControls = {
      throttle: 0.5,
      yaw: 0.0,
      pitch: 0.0,
      roll: 0.0
    };

    // In-Game Virtual Flight Sticks (Touch + Mouse Drag)
    this.virtualStickControls = {
      throttle: 0.5,
      yaw: 0.0,
      pitch: 0.0,
      roll: 0.0,
      active: false
    };

    this.keys = {};
    this.isListening = false;
    this.lastRemoteTime = 0;

    // Gamepad state tracking & debouncing
    this.gamepadConnected = false;
    this.gamepadName = '';
    this.lastGamepadButtons = [];
    this.onGimbalPitchChange = options.onGimbalPitchChange || null;

    // Callbacks
    this.onCameraToggle = options.onCameraToggle || null;
    this.onModeToggle = options.onModeToggle || null;
    this.onDroneEyeToggle = options.onDroneEyeToggle || null;
    this.onToggleSticks = options.onToggleSticks || null;
    this.onReset = options.onReset || null;
    this.onPhoto = options.onPhoto || null;
    this.onRecord = options.onRecord || null;

    this._onKeyDown = this.handleKeyDown.bind(this);
    this._onKeyUp = this.handleKeyUp.bind(this);

    this.attach();
    this.initRemote();
    this.initGamepadEvents();
  }

  attach() {
    if (typeof window === 'undefined' || this.isListening) return;
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.isListening = true;
  }

  detach() {
    if (typeof window === 'undefined' || !this.isListening) return;
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.isListening = false;
    this.keys = {};
  }

  handleKeyDown(e) {
    this.keys[e.code] = true;

    if (e.code === 'Space') {
      e.preventDefault();
      if (this.physics) {
        if (!this.physics.isArmed) this.physics.triggerTakeoff();
        else this.physics.triggerLanding();
      }
    } else if (e.code === 'KeyR') {
      if (this.onReset) this.onReset();
      else if (this.physics) this.physics.reset();
    } else if (e.code === 'KeyT') {
      if (this.physics) this.physics.triggerTurtleMode();
    } else if (e.code === 'KeyC') {
      if (this.onCameraToggle) this.onCameraToggle();
    } else if (e.code === 'KeyV') {
      if (this.onDroneEyeToggle) this.onDroneEyeToggle();
    } else if (e.code === 'KeyM') {
      if (this.onModeToggle) this.onModeToggle();
    } else if (e.code === 'KeyP') {
      if (this.onPhoto) this.onPhoto();
    } else if (e.code === 'KeyH') {
      if (this.physics) this.physics.triggerRTH();
    } else if (e.code === 'KeyF') {
      if (this.physics) this.physics.triggerFlip('pitch', 1);
    } else if (e.code === 'KeyL') {
      if (this.physics) this.physics.toggleLights();
    } else if (e.code === 'KeyJ') {
      if (this.onToggleSticks) this.onToggleSticks();
    } else if (e.code === 'BracketLeft') {
      if (this.physics && this.physics.snapTurn90) this.physics.snapTurn90(-1);
    } else if (e.code === 'BracketRight') {
      if (this.physics && this.physics.snapTurn90) this.physics.snapTurn90(1);
    } else if (e.code === 'KeyN') {
      if (typeof window !== 'undefined' && window.toggleNightVision) window.toggleNightVision();
    }
  }

  handleKeyUp(e) {
    this.keys[e.code] = false;
  }

  initRemote() {
    if (this.remoteSync) {
      this.remoteSync.onInputReceived = (controls) => {
        if (typeof controls.throttle === 'number') this.remoteControls.throttle = controls.throttle;
        if (typeof controls.pitch === 'number') this.remoteControls.pitch = controls.pitch;
        if (typeof controls.roll === 'number') this.remoteControls.roll = controls.roll;
        if (typeof controls.yaw === 'number') this.remoteControls.yaw = controls.yaw;
        if (controls.armed && this.physics && !this.physics.isArmed) {
          this.physics.arm();
        }
        this.lastRemoteTime = performance.now();
      };
    }
  }

  initGamepadEvents() {
    if (typeof window === 'undefined') return;
    window.addEventListener('gamepadconnected', (e) => {
      this.gamepadConnected = true;
      this.gamepadName = e.gamepad.id || 'Wireless Gamepad (SZ-A1008)';
      this.showGamepadBanner(`🎮 GAMEPAD CONNECTED: ${this.gamepadName}`);
    });

    window.addEventListener('gamepaddisconnected', () => {
      this.gamepadConnected = false;
      this.showGamepadBanner('⚠ GAMEPAD DISCONNECTED');
    });
  }

  showGamepadBanner(text) {
    const banner = document.getElementById('stunt-banner');
    if (banner) {
      banner.innerText = text;
      banner.classList.add('show');
      setTimeout(() => banner.classList.remove('show'), 3000);
    }
  }

  update(dt = 0.016) {
    // 1. Check Keyboard Inputs
    let keyPitch = 0.0;
    let keyRoll = 0.0;
    let keyYaw = 0.0;
    let keyThrottle = 0.5;
    let isKeyActive = false;

    if (this.keys['KeyW'] || this.keys['ArrowUp']) { keyPitch += 1.0; isKeyActive = true; }
    if (this.keys['KeyS'] || this.keys['ArrowDown']) { keyPitch -= 1.0; isKeyActive = true; }
    if (this.keys['KeyD'] || this.keys['ArrowRight']) { keyRoll += 0.85; keyYaw += 0.90; isKeyActive = true; }
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) { keyRoll -= 0.85; keyYaw -= 0.90; isKeyActive = true; }
    if (this.keys['KeyE']) { keyYaw += 1.0; isKeyActive = true; }
    if (this.keys['KeyQ']) { keyYaw -= 1.0; isKeyActive = true; }

    if (this.keys['ShiftLeft'] || this.keys['ShiftRight']) { keyThrottle = 0.95; isKeyActive = true; }
    else if (this.keys['ControlLeft'] || this.keys['ControlRight']) { keyThrottle = 0.15; isKeyActive = true; }

    // 2. Poll Hardware Gamepad (e.g. Model SZ-A1008)
    const gpControls = this.pollGamepad();
    const isGpActive = !!(gpControls && (
      Math.abs(gpControls.pitch) > 0.05 ||
      Math.abs(gpControls.roll) > 0.05 ||
      Math.abs(gpControls.yaw) > 0.05 ||
      Math.abs(gpControls.throttle - 0.5) > 0.08
    ));

    // 3. Selection & Priority
    let targetPitch = 0.0;
    let targetRoll = 0.0;
    let targetYaw = 0.0;
    let targetThrottle = 0.5;

    const isRemoteActive = (performance.now() - this.lastRemoteTime < 1500);

    if (isKeyActive) {
      targetPitch = keyPitch;
      targetRoll = keyRoll;
      targetYaw = keyYaw;
      targetThrottle = keyThrottle;
    } else if (this.virtualStickControls.active) {
      targetPitch = this.virtualStickControls.pitch;
      targetRoll = this.virtualStickControls.roll;
      targetYaw = this.virtualStickControls.yaw;
      targetThrottle = this.virtualStickControls.throttle;
    } else if (isRemoteActive) {
      targetPitch = this.remoteControls.pitch;
      targetRoll = this.remoteControls.roll;
      targetYaw = this.remoteControls.yaw;
      targetThrottle = this.remoteControls.throttle;
    } else if (isGpActive) {
      targetPitch = gpControls.pitch;
      targetRoll = gpControls.roll;
      targetYaw = gpControls.yaw;
      targetThrottle = gpControls.throttle;
    }

    // High responsiveness smoothing
    const smoothRate = Math.min(1.0, 26.0 * dt);
    this.controls.pitch += (targetPitch - this.controls.pitch) * smoothRate;
    this.controls.roll += (targetRoll - this.controls.roll) * smoothRate;
    this.controls.yaw += (targetYaw - this.controls.yaw) * smoothRate;
    this.controls.throttle += (targetThrottle - this.controls.throttle) * smoothRate;

    return this.controls;
  }

  setVirtualStick(throttle, yaw, pitch, roll, active = true) {
    if (typeof throttle === 'number') this.virtualStickControls.throttle = throttle;
    if (typeof yaw === 'number') this.virtualStickControls.yaw = yaw;
    if (typeof pitch === 'number') this.virtualStickControls.pitch = pitch;
    if (typeof roll === 'number') this.virtualStickControls.roll = roll;
    this.virtualStickControls.active = active;
  }

  pollGamepad() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const gamepads = navigator.getGamepads();
    if (!gamepads) return null;

    for (let i = 0; i < gamepads.length; i++) {
      const gp = gamepads[i];
      if (gp && gp.connected) {
        this.gamepadConnected = true;

        // Process Buttons with single-click edge debouncing
        this.processGamepadButtons(gp.buttons);

        // Deadzone filter for analog sticks
        const deadzone = 0.06;
        const dz = (v) => Math.abs(v) < deadzone ? 0 : (v - Math.sign(v) * deadzone) / (1 - deadzone);

        // Standard Mode 2 Gamepad Axis Mapping:
        // Left Stick: Axes 0 (Yaw), Axes 1 (Throttle)
        // Right Stick: Axes 2 (Roll), Axes 3 (Pitch)
        const yaw = dz(gp.axes[0] || 0);
        const rawThr = dz(gp.axes[1] || 0);
        const roll = dz(gp.axes[2] || 0);
        const pitch = -dz(gp.axes[3] || 0);

        // Map stick throttle (-1 is pushed forward/up = 1.0 throttle, +1 is down = 0.0)
        const throttle = Math.max(0, Math.min(1, (1.0 - rawThr) / 2.0));

        return { throttle, yaw, pitch, roll };
      }
    }
    return null;
  }

  processGamepadButtons(buttons) {
    if (!buttons || buttons.length === 0) return;

    const isPressed = (idx) => {
      const b = buttons[idx];
      if (!b) return false;
      return typeof b === 'object' ? b.pressed : b > 0.5;
    };

    const isEdgeClick = (idx) => {
      const pressed = isPressed(idx);
      const wasPressed = !!this.lastGamepadButtons[idx];
      return pressed && !wasPressed;
    };

    // Button 0 (A / Cross): Takeoff / Land Toggle
    if (isEdgeClick(0)) {
      if (this.physics) {
        if (!this.physics.isArmed) this.physics.triggerTakeoff();
        else this.physics.triggerLanding();
      }
    }

    // Button 1 (B / Circle): Return to Home (RTH)
    if (isEdgeClick(1)) {
      if (this.physics) this.physics.triggerRTH();
    }

    // Button 2 (X / Square): 360° Acrobatic Flip
    if (isEdgeClick(2)) {
      if (this.physics) this.physics.triggerFlip('pitch', 1);
    }

    // Button 3 (Y / Triangle): Reset Drone to Spawn
    if (isEdgeClick(3)) {
      if (this.onReset) this.onReset();
      else if (this.physics) this.physics.reset();
    }

    // Button 4 (L1 / LB): Cycle Camera View
    if (isEdgeClick(4)) {
      if (this.onCameraToggle) this.onCameraToggle();
    }

    // Button 5 (R1 / RB): Take Photo
    if (isEdgeClick(5)) {
      if (this.onPhoto) this.onPhoto();
    }

    // Button 6 (L2 / LT): Cycle Drone Eye Vision Mode
    if (isEdgeClick(6)) {
      if (this.onDroneEyeToggle) this.onDroneEyeToggle();
    }

    // Button 7 (R2 / RT): Toggle Video Recording
    if (isEdgeClick(7)) {
      if (this.onRecord) this.onRecord();
    }

    // Button 8 (Select / Back): Turtle Mode (recover from upside down)
    if (isEdgeClick(8)) {
      if (this.physics) this.physics.triggerTurtleMode();
    }

    // Button 9 (Start): Arm / Disarm Motors
    if (isEdgeClick(9)) {
      if (this.physics) {
        if (this.physics.isArmed) this.physics.disarm();
        else this.physics.arm();
      }
    }

    // D-Pad Left / Right (Buttons 14, 15): Cycle Flight Modes (Normal / Sport / Cinematic / Manual)
    if (isEdgeClick(14) || isEdgeClick(15)) {
      if (this.onModeToggle) this.onModeToggle();
    }

    // Update button states for next frame
    for (let i = 0; i < buttons.length; i++) {
      this.lastGamepadButtons[i] = isPressed(i);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = InputManager;
} else if (typeof window !== 'undefined') {
  window.InputManager = InputManager;
}
