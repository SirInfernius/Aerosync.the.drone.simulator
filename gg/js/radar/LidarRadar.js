/**
 * LidarRadar.js - 3D Spatial LiDAR Proximity Radar & Tactical Mini-Map
 */
class LidarRadar {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.width = this.canvas ? this.canvas.width : 220;
    this.height = this.canvas ? this.canvas.height : 220;

    this.scanRadius = 220; // Meters
    this.scale = (this.width / 2) / this.scanRadius;
    this.nearestObstacleDist = 999;
  }

  render(dronePos, droneYaw, buildingBoxes = [], homePos = null, waypointPos = null, audioEngine = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const cx = this.width / 2;
    const cy = this.height / 2;

    // Clear Canvas with dark radar glass background
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = '#061019';
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(cx, cy);

    // 1. Radar Grid Concentric Circles (50m, 100m, 150m, 200m)
    ctx.strokeStyle = 'rgba(0, 255, 204, 0.2)';
    ctx.lineWidth = 1;
    [50, 100, 150, 200].forEach(r => {
      const pr = r * this.scale;
      ctx.beginPath();
      ctx.arc(0, 0, pr, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Crosshair axis lines
    ctx.strokeStyle = 'rgba(0, 255, 204, 0.15)';
    ctx.beginPath();
    ctx.moveTo(-cx, 0); ctx.lineTo(cx, 0);
    ctx.moveTo(0, -cy); ctx.lineTo(0, cy);
    ctx.stroke();

    // 2. Real 3D Building Footprints Rendering
    let nearest = 999;
    ctx.fillStyle = 'rgba(40, 75, 95, 0.75)';
    ctx.strokeStyle = 'rgba(0, 220, 255, 0.4)';

    for (let i = 0; i < buildingBoxes.length; i++) {
      const b = buildingBoxes[i];
      const dx = b.x - dronePos.x;
      const dz = b.z - dronePos.z;

      const dist = Math.hypot(dx, dz);
      if (dist > this.scanRadius + 40) continue;

      const px = dx * this.scale;
      const py = dz * this.scale;
      const pw = Math.max(3, b.w * this.scale);
      const pd = Math.max(3, b.d * this.scale);

      // Check if drone altitude is within building vertical elevation interval
      const baseY = (b.baseY !== undefined && Number.isFinite(b.baseY)) ? b.baseY : 0;
      if (dronePos.y < baseY + b.h + 2 && dronePos.y > baseY - 2) {
        nearest = Math.min(nearest, dist - (Math.max(b.w, b.d) / 2));
      }

      ctx.fillRect(px - pw / 2, py - pd / 2, pw, pd);
      ctx.strokeRect(px - pw / 2, py - pd / 2, pw, pd);
    }

    this.nearestObstacleDist = Math.max(0, nearest);

    // 3. Obstacle Proximity Warning Arcs (Green / Amber / Red)
    if (this.nearestObstacleDist < 30) {
      ctx.lineWidth = 3;
      if (this.nearestObstacleDist < 6) {
        // Red Alert (Obstacle < 6m)
        ctx.strokeStyle = '#ff0033';
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.stroke();

        if (audioEngine && Math.random() < 0.15) {
          audioEngine.playObstacleWarning();
        }
      } else if (this.nearestObstacleDist < 15) {
        // Amber Caution
        ctx.strokeStyle = '#ffaa00';
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 4. Smart Breadcrumb Trail & RTH / AI Route Rendering
    const breadcrumbs = (window.dronePhysics && window.dronePhysics.flightBreadcrumbs) || [];
    const isRth = window.dronePhysics && window.dronePhysics.rthActive;
    const isAiMission = window.dronePhysics && window.dronePhysics.aiMissionActive;

    if (breadcrumbs.length > 1) {
      ctx.lineWidth = isRth ? 2.5 : 1.2;
      ctx.strokeStyle = isRth ? '#00ff88' : 'rgba(0, 242, 254, 0.4)';
      ctx.setLineDash(isRth ? [4, 3] : [2, 2]);

      ctx.beginPath();
      for (let i = 0; i < breadcrumbs.length; i++) {
        const pt = breadcrumbs[i];
        const bx = (pt.x - dronePos.x) * this.scale;
        const by = (pt.z - dronePos.z) * this.scale;
        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // AI Mission Waypoint Route
    const aiWaypoints = (window.dronePhysics && window.dronePhysics.aiMissionWaypoints) || [];
    if (isAiMission && aiWaypoints.length > 0) {
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#ff0077';
      ctx.setLineDash([5, 3]);

      ctx.beginPath();
      ctx.moveTo(0, 0); // from drone
      aiWaypoints.forEach((wp, idx) => {
        const wx = (wp.x - dronePos.x) * this.scale;
        const wy = (wp.z - dronePos.z) * this.scale;
        ctx.lineTo(wx, wy);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw WP Nodes
      aiWaypoints.forEach((wp, idx) => {
        const wx = (wp.x - dronePos.x) * this.scale;
        const wy = (wp.z - dronePos.z) * this.scale;
        ctx.fillStyle = idx === window.dronePhysics.aiMissionIndex ? '#00ff88' : '#ff0077';
        ctx.beginPath();
        ctx.arc(wx, wy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = 'bold 8px monospace';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`${idx + 1}`, wx + 5, wy - 2);
      });
    }

    // 5. Home Point Marker [H]
    if (homePos) {
      const hdx = (homePos.x - dronePos.x) * this.scale;
      const hdz = (homePos.z - dronePos.z) * this.scale;
      const hDist = Math.hypot(hdx, hdz);

      // Clamp to radar edge if out of view
      let hx = hdx;
      let hy = hdz;
      if (hDist > cx - 12) {
        hx = (hdx / hDist) * (cx - 12);
        hy = (hdz / hDist) * (cy - 12);
      }

      ctx.fillStyle = '#00ffcc';
      ctx.beginPath();
      ctx.arc(hx, hy, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = 'bold 9px monospace';
      ctx.fillText('H', hx - 3, hy - 6);
    }

    // 6. Waypoint / Mission Marker [WP]
    if (waypointPos) {
      const wdx = (waypointPos.x - dronePos.x) * this.scale;
      const wdz = (waypointPos.z - dronePos.z) * this.scale;
      const wDist = Math.hypot(wdx, wdz);

      let wx = wdx;
      let wy = wdz;
      if (wDist > cx - 12) {
        wx = (wdx / wDist) * (cx - 12);
        wy = (wdz / wDist) * (cy - 12);
      }

      ctx.fillStyle = '#ff0077';
      ctx.beginPath();
      ctx.arc(wx, wy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = 'bold 9px monospace';
      ctx.fillText('WP', wx - 6, wy - 6);
    }

    // 7. Drone Heading Triangle
    ctx.rotate(droneYaw);
    ctx.fillStyle = '#00ffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // 8. Text Status Display
    ctx.fillStyle = isRth ? '#00ff88' : (isAiMission ? '#ff0077' : '#00ffcc');
    ctx.font = 'bold 9px monospace';
    if (isRth) {
      const rthState = (window.dronePhysics && window.dronePhysics.rthState) ? window.dronePhysics.rthState.toUpperCase() : 'ACTIVE';
      ctx.fillText(`🏠 RTH: ${rthState}`, 8, 14);
    } else if (isAiMission) {
      ctx.fillText(`✈️ AUTOPILOT ACTIVE`, 8, 14);
    } else {
      ctx.fillText(`LIDAR: ${this.nearestObstacleDist < 900 ? this.nearestObstacleDist.toFixed(1) + 'm' : 'CLEAR'}`, 8, 14);
    }
  }
}

// Global Export
window.LidarRadar = LidarRadar;
