/**
 * Multi-Touch Dual Virtual Joystick Engine
 * Supports simultaneous multi-finger touches with independent pointer tracking.
 */

class MultiTouchJoy {
  constructor(options = {}) {
    this.container = options.container || document.body;
    this.mode = options.mode || 'arcade'; // 'arcade', 'angle', 'acro'
    this.springThrottle = options.springThrottle !== undefined ? options.springThrottle : true;
    
    // Joystick state output (-1.0 to 1.0, throttle 0.0 to 1.0)
    this.state = {
      throttle: 0.5,
      yaw: 0.0,
      pitch: 0.0,
      roll: 0.0
    };

    // Tracking pointers
    this.leftPointerId = null;
    this.rightPointerId = null;

    // Joystick DOM elements
    this.leftBase = null;
    this.leftKnob = null;
    this.rightBase = null;
    this.rightKnob = null;

    this.radius = options.radius || 60; // Max stick travel radius in px
    this.deadzone = 0.04;

    this.initDOM();
    this.bindEvents();
  }

  initDOM() {
    this.wrapper = document.createElement('div');
    this.wrapper.className = 'touch-joysticks-layer';

    // Left Joystick Zone
    this.leftZone = document.createElement('div');
    this.leftZone.className = 'joy-zone joy-zone-left';
    
    this.leftBase = document.createElement('div');
    this.leftBase.className = 'joy-base';
    this.leftKnob = document.createElement('div');
    this.leftKnob.className = 'joy-knob';
    this.leftBase.appendChild(this.leftKnob);
    this.leftZone.appendChild(this.leftBase);

    // Right Joystick Zone
    this.rightZone = document.createElement('div');
    this.rightZone.className = 'joy-zone joy-zone-right';
    
    this.rightBase = document.createElement('div');
    this.rightBase.className = 'joy-base';
    this.rightKnob = document.createElement('div');
    this.rightKnob.className = 'joy-knob';
    this.rightBase.appendChild(this.rightKnob);
    this.rightZone.appendChild(this.rightBase);

    this.wrapper.appendChild(this.leftZone);
    this.wrapper.appendChild(this.rightZone);
    this.container.appendChild(this.wrapper);
  }

  bindEvents() {
    // We use Pointer Events with setPointerCapture for bulletproof simultaneous multi-touch tracking
    const handlePointerDown = (e, isLeft) => {
      e.preventDefault();
      const zone = isLeft ? this.leftZone : this.rightZone;
      const base = isLeft ? this.leftBase : this.rightBase;
      const knob = isLeft ? this.leftKnob : this.rightKnob;

      if (isLeft && this.leftPointerId === null) {
        this.leftPointerId = e.pointerId;
        zone.setPointerCapture(e.pointerId);
        this.updateStickPosition(e, base, knob, isLeft);
      } else if (!isLeft && this.rightPointerId === null) {
        this.rightPointerId = e.pointerId;
        zone.setPointerCapture(e.pointerId);
        this.updateStickPosition(e, base, knob, isLeft);
      }
    };

    const handlePointerMove = (e, isLeft) => {
      if (isLeft && e.pointerId === this.leftPointerId) {
        e.preventDefault();
        this.updateStickPosition(e, this.leftBase, this.leftKnob, true);
      } else if (!isLeft && e.pointerId === this.rightPointerId) {
        e.preventDefault();
        this.updateStickPosition(e, this.rightBase, this.rightKnob, false);
      }
    };

    const handlePointerUp = (e, isLeft) => {
      if (isLeft && e.pointerId === this.leftPointerId) {
        e.preventDefault();
        this.leftPointerId = null;
        this.resetStick(true);
      } else if (!isLeft && e.pointerId === this.rightPointerId) {
        e.preventDefault();
        this.rightPointerId = null;
        this.resetStick(false);
      }
    };

    // Left Zone Events
    this.leftZone.addEventListener('pointerdown', (e) => handlePointerDown(e, true));
    this.leftZone.addEventListener('pointermove', (e) => handlePointerMove(e, true));
    this.leftZone.addEventListener('pointerup', (e) => handlePointerUp(e, true));
    this.leftZone.addEventListener('pointercancel', (e) => handlePointerUp(e, true));

    // Right Zone Events
    this.rightZone.addEventListener('pointerdown', (e) => handlePointerDown(e, false));
    this.rightZone.addEventListener('pointermove', (e) => handlePointerMove(e, false));
    this.rightZone.addEventListener('pointerup', (e) => handlePointerUp(e, false));
    this.rightZone.addEventListener('pointercancel', (e) => handlePointerUp(e, false));
  }

  updateStickPosition(e, base, knob, isLeft) {
    const rect = base.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    let dx = e.clientX - centerX;
    let dy = e.clientY - centerY;

    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > this.radius) {
      dx = (dx / distance) * this.radius;
      dy = (dy / distance) * this.radius;
    }

    // Move knob visually
    knob.style.transform = `translate(${dx}px, ${dy}px)`;

    // Normalized outputs -1.0 to 1.0
    let normX = dx / this.radius;
    let normY = -dy / this.radius; // Inverted so UP is positive

    if (Math.abs(normX) < this.deadzone) normX = 0;
    if (Math.abs(normY) < this.deadzone) normY = 0;

    if (isLeft) {
      this.state.yaw = normX; // -1 (left) to +1 (right)
      if (this.springThrottle) {
        // Map -1..1 to 0..1 with 0.5 at center
        this.state.throttle = THREE.MathUtils.clamp((normY + 1) / 2, 0, 1);
      } else {
        // Absolute bottom is 0, top is 1
        this.state.throttle = THREE.MathUtils.clamp((normY + 1) / 2, 0, 1);
      }
    } else {
      this.state.roll = normX;   // -1 (left) to +1 (right)
      this.state.pitch = -normY; // In aviation: push forward (UP) = pitch down/forward, pull back = pitch up
    }
  }

  resetStick(isLeft) {
    if (isLeft) {
      this.state.yaw = 0;
      if (this.springThrottle) {
        this.state.throttle = 0.5; // Return to center hover
        this.leftKnob.style.transform = 'translate(0px, 0px)';
      } else {
        // Keep current throttle Y, reset yaw X
        const currentY = (1.0 - this.state.throttle * 2) * this.radius;
        this.leftKnob.style.transform = `translate(0px, ${currentY}px)`;
      }
    } else {
      this.state.pitch = 0;
      this.state.roll = 0;
      this.rightKnob.style.transform = 'translate(0px, 0px)';
    }
  }

  setSpringThrottle(enable) {
    this.springThrottle = enable;
    if (enable && this.leftPointerId === null) {
      this.resetStick(true);
    }
  }

  getState() {
    return { ...this.state };
  }

  show() {
    this.wrapper.style.display = 'flex';
  }

  hide() {
    this.wrapper.style.display = 'none';
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = MultiTouchJoy;
} else if (typeof window !== 'undefined') {
  window.MultiTouchJoy = MultiTouchJoy;
}
