/**
 * Betaflight FPV On-Screen Display (OSD) Engine
 * Renders high-contrast flight HUD, artificial horizon ladder, flight mode badge,
 * battery telemetry, throttle bar, speed, altitude, and stunt combo announcements.
 */

class FpvOSD {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    
    this.startTime = Date.now();
    this.stuntMessage = null;
    this.stuntTimer = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  showStunt(stuntEvent) {
    this.stuntMessage = stuntEvent;
    this.stuntTimer = 2.5; // Display for 2.5 seconds
  }

  update(dt, physics, stuntDetector, cameraMode) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.stuntTimer > 0) {
      this.stuntTimer -= dt;
      if (this.stuntTimer <= 0) this.stuntMessage = null;
    }

    const cx = this.width / 2;
    const cy = this.height / 2;

    // Betaflight font styling
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 4;
    ctx.lineWidth = 2;

    // 1. Center Crosshair / Drone Reticle (in FPV mode)
    if (cameraMode === 'fpv') {
      this.drawCrosshair(ctx, cx, cy);
      this.drawArtificialHorizon(ctx, cx, cy, physics);
    }

    // 2. Top-Left: Flight Mode & Armed Status
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px "Courier New", monospace';
    
    let modeColor = '#00ff88';
    if (physics.flightMode === 'angle') modeColor = '#00ffff';
    if (physics.flightMode === 'acro') modeColor = '#ff00aa';

    ctx.fillStyle = modeColor;
    ctx.fillText(`MODE: ${physics.flightMode.toUpperCase()}`, 30, 40);

    // Arm state
    if (physics.isCrashed) {
      ctx.fillStyle = '#ff2222';
      ctx.fillText('STATUS: ! CRASHED ! (PRESS R TO RESPAWN)', 30, 65);
    } else if (!physics.isArmed) {
      ctx.fillStyle = '#ffaa00';
      ctx.fillText('STATUS: DISARMED (SPACE TO ARM)', 30, 65);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillText('STATUS: ARMED', 30, 65);
    }

    // Camera Uptilt
    ctx.fillStyle = '#aaaaaa';
    ctx.font = '13px "Courier New", monospace';
    ctx.fillText(`CAM TILT: ${physics.cameraAngle}°`, 30, 90);

    // 3. Top-Right: RSSI, Stunt Score & Flight Timer
    ctx.textAlign = 'right';
    const elapsedSec = Math.floor((Date.now() - this.startTime) / 1000);
    const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const secs = String(elapsedSec % 60).padStart(2, '0');

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.fillText(`TIME: ${mins}:${secs}`, this.width - 30, 40);
    ctx.fillText(`RSSI: 99% 📶`, this.width - 30, 65);

    if (stuntDetector) {
      ctx.fillStyle = '#ffaa00';
      ctx.fillText(`SCORE: ${stuntDetector.score} PTS`, this.width - 30, 90);
      if (stuntDetector.combo > 1) {
        ctx.fillStyle = '#ff00ff';
        ctx.fillText(`COMBO: x${stuntDetector.combo} 🔥`, this.width - 30, 115);
      }
    }

    // 4. Bottom-Left: Throttle Gauge & Motor Outputs
    ctx.textAlign = 'left';
    const avgThrot = ((physics.motors[0] + physics.motors[1] + physics.motors[2] + physics.motors[3]) / 4) * 100;
    const avgRpm = Math.round((physics.motorRpm[0] + physics.motorRpm[1]) / 2 / 100) / 10; // kRPM

    ctx.fillStyle = '#00ffcc';
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillText(`THR: ${Math.round(avgThrot)}%`, 30, this.height - 70);
    ctx.fillText(`RPM: ${avgRpm}k`, 30, this.height - 45);

    // Mini Throttle Bar
    ctx.strokeStyle = '#445566';
    ctx.strokeRect(30, this.height - 180, 14, 100);
    ctx.fillStyle = '#00ffcc';
    const barHeight = (avgThrot / 100) * 98;
    ctx.fillRect(31, this.height - 81 - barHeight, 12, barHeight);

    // 5. Bottom-Right: Speed & Altitude & Variometer
    ctx.textAlign = 'right';
    const speedKmh = Math.round(physics.velocity.length() * 3.6);
    const altM = (physics.position.y).toFixed(1);
    const climbRate = (physics.velocity.y).toFixed(1);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.fillText(`SPD: ${speedKmh} KM/H`, this.width - 30, this.height - 70);
    ctx.fillText(`ALT: ${altM} M (${climbRate > 0 ? '+' : ''}${climbRate} m/s)`, this.width - 30, this.height - 45);

    // 6. Bottom-Center: Battery Voltage & Remaining Capacity
    ctx.textAlign = 'center';
    const batt = physics.battery;
    let battColor = '#00ff88';
    if (batt.percentage < 30 || batt.voltage < 14.0) battColor = '#ffaa00';
    if (batt.percentage < 15 || batt.voltage < 13.5) battColor = '#ff2222';

    ctx.fillStyle = battColor;
    ctx.font = 'bold 16px "Courier New", monospace';
    ctx.fillText(`🔋 ${batt.voltage.toFixed(2)}V  ${Math.round(batt.percentage)}%  4S`, cx, this.height - 45);

    // 7. Center Stunt Notification Banner
    if (this.stuntMessage) {
      this.drawStuntBanner(ctx, cx, cy - 100);
    }
  }

  drawCrosshair(ctx, cx, cy) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1.5;

    // Center Cross
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy);
    ctx.lineTo(cx - 6, cy);
    ctx.moveTo(cx + 6, cy);
    ctx.lineTo(cx + 20, cy);
    ctx.moveTo(cx, cy - 20);
    ctx.lineTo(cx, cy - 6);
    ctx.moveTo(cx, cy + 6);
    ctx.lineTo(cx, cy + 20);
    ctx.stroke();

    // Center dot
    ctx.fillStyle = '#00ffcc';
    ctx.beginPath();
    ctx.arc(cx, cy, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  drawArtificialHorizon(ctx, cx, cy, physics) {
    const pitch = physics.rotation.x;
    const roll = physics.rotation.z;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(roll);

    const pitchOffset = pitch * 180; // px displacement per radian

    ctx.strokeStyle = 'rgba(0, 255, 200, 0.45)';
    ctx.lineWidth = 1.5;

    // Horizon line
    ctx.beginPath();
    ctx.moveTo(-70, pitchOffset);
    ctx.lineTo(70, pitchOffset);
    ctx.stroke();

    // Pitch ladder rungs (+15, -15, +30, -30 deg)
    const ladderSteps = [-30, -15, 15, 30];
    ctx.font = '10px "Courier New", monospace';
    ctx.fillStyle = 'rgba(0, 255, 200, 0.5)';
    ctx.textAlign = 'right';

    ladderSteps.forEach(deg => {
      const rad = THREE.MathUtils.degToRad(deg);
      const y = pitchOffset - rad * 180;
      if (Math.abs(y) < 140) {
        ctx.beginPath();
        ctx.moveTo(-35, y);
        ctx.lineTo(35, y);
        ctx.stroke();
        ctx.fillText(`${deg}°`, -40, y + 3);
      }
    });

    ctx.restore();
  }

  drawStuntBanner(ctx, cx, cy) {
    const stunt = this.stuntMessage;
    const scale = Math.min(1.0, (2.5 - this.stuntTimer) * 4); // Pop-in effect

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Glow background
    ctx.fillStyle = 'rgba(10, 20, 35, 0.85)';
    ctx.strokeStyle = '#00ffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-160, -30, 320, 60, 8);
    ctx.fill();
    ctx.stroke();

    // Trick Name
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.fillStyle = '#00ffcc';
    ctx.fillText(`⚡ ${stunt.name} ⚡`, 0, -5);

    // Points & Combo
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillStyle = '#ff00aa';
    ctx.fillText(`+${stunt.points} PTS (x${stunt.combo} COMBO)`, 0, 18);

    ctx.restore();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FpvOSD;
} else if (typeof window !== 'undefined') {
  window.FpvOSD = FpvOSD;
}
