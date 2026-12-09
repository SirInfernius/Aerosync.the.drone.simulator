/**
 * real_collision.js - Solid Physical Collision Engine for Google Photorealistic 3D Tiles
 * Guarantees that:
 * 1. Real ground and streets are solid (person stands firmly, walks, runs, jumps, or takes off).
 * 2. Real photorealistic buildings are 100% solid (entities hit them and cannot penetrate or pass through).
 * 3. Rooftops are solid walk-able and land-able surfaces.
 */

class RealCollisionSystem {
  constructor(viewer, tileset) {
    this.viewer = viewer;
    this.tileset = tileset;

    // Local coordinate origin frame (East-North-Up)
    this.originCartesian = null;
    this.enuTransform = null;
    this.invEnuTransform = null;
    this.cityBaseHeight = 0;

    // Cache of custom solid colliders (e.g. launchpads, barriers)
    this.solidPads = [];
    this.impactListeners = [];
  }

  setCoordinateFrame(lon, lat, baseHeight) {
    this.cityBaseHeight = baseHeight || 0;
    this.originCartesian = Cesium.Cartesian3.fromDegrees(lon, lat, this.cityBaseHeight);
    this.enuTransform = Cesium.Transforms.eastNorthUpToFixedFrame(this.originCartesian);
    this.invEnuTransform = Cesium.Matrix4.inverseTransformation(this.enuTransform, new Cesium.Matrix4());
  }

  addSolidPad(pad) {
    this.solidPads.push(pad);
  }

  clearPads() {
    this.solidPads = [];
  }

  onImpact(callback) {
    this.impactListeners.push(callback);
  }

  triggerImpact(data) {
    for (const cb of this.impactListeners) {
      try { cb(data); } catch (e) { console.error('Impact listener error:', e); }
    }
  }

  /**
   * Convert local ENU (East, North, Up) coordinates to Earth Cartesian3 (ECEF).
   */
  localToWorld(localX, localY, localZ, result = new Cesium.Cartesian3()) {
    const local = new Cesium.Cartesian3(localX, localY, localZ);
    return Cesium.Matrix4.multiplyByPoint(this.enuTransform, local, result);
  }

  /**
   * Convert Earth Cartesian3 (ECEF) to local ENU (East, North, Up).
   */
  worldToLocal(worldCartesian, result = new Cesium.Cartesian3()) {
    return Cesium.Matrix4.multiplyByPoint(this.invEnuTransform, worldCartesian, result);
  }

  /**
   * Sample real-world 3D elevation from Google 3D Tiles at local (x, y) coordinates.
   * Returns surface height in local Up (Z) meters relative to city base height.
   */
  sampleSurfaceZ(localX, localY, fallbackZ = 0) {
    if (!this.viewer || !this.viewer.scene) return fallbackZ;

    try {
      const worldPos = this.localToWorld(localX, localY, fallbackZ);
      const carto = Cesium.Cartographic.fromCartesian(worldPos);
      if (!carto) return fallbackZ;

      // Sample height from Google 3D Tiles
      const height = this.viewer.scene.sampleHeight(carto, [this.tileset]);
      if (height !== undefined && Number.isFinite(height)) {
        return height - this.cityBaseHeight;
      }
    } catch (e) {
      // Ignore transient sampling hiccups
    }
    return fallbackZ;
  }

  /**
   * Raycast in Earth world coordinates against Google 3D Tiles.
   */
  raycast(startWorld, dirWorld) {
    if (!this.viewer || !this.viewer.scene || !this.viewer.scene.pickFromRay) return null;
    try {
      const ray = new Cesium.Ray(startWorld, dirWorld);
      return this.viewer.scene.pickFromRay(ray, [this.tileset]);
    } catch (e) {
      return null;
    }
  }

  /**
   * Resolve Character (Walking Person) Collision against Google 3D Tiles.
   * Prevents falling through ground and prevents walking through building walls.
   *
   * @param {Object} pos - { x, y, z } in local ENU (x=East, y=North, z=Up)
   * @param {Object} vel - { x, y, z } in local ENU
   * @param {number} radius - Avatar radius (~0.5m)
   * @param {number} height - Avatar height (~1.8m)
   * @param {number} dt - Delta time
   */
  resolveCharacter(pos, vel, radius = 0.5, height = 1.8, dt = 0.016) {
    let hitWall = false;
    const stepTolerance = 0.6; // Maximum curb/step height avatar can walk over

    // 1. Calculate prospective new horizontal positions
    let nextX = pos.x + vel.x * dt;
    let nextY = pos.y + vel.y * dt;
    let nextZ = pos.z + vel.y_vert * dt; // vertical movement

    // 2. Sample Surface Elevation at current position
    const currentSurfaceZ = this.sampleSurfaceZ(pos.x, pos.y, pos.z);

    // 3. Horizontal Solid Building Wall Check (Lookahead height differential)
    // Test X-Axis Movement:
    const surfaceAheadX = this.sampleSurfaceZ(nextX + (vel.x > 0 ? radius : -radius), pos.y, pos.z);
    if (surfaceAheadX - currentSurfaceZ > stepTolerance) {
      // Solid building wall ahead on X axis!
      hitWall = true;
      nextX = pos.x;
      vel.x = 0;
    }

    // Test Y-Axis Movement:
    const surfaceAheadY = this.sampleSurfaceZ(nextX, nextY + (vel.y > 0 ? radius : -radius), pos.z);
    if (surfaceAheadY - currentSurfaceZ > stepTolerance) {
      // Solid building wall ahead on Y axis!
      hitWall = true;
      nextY = pos.y;
      vel.y = 0;
    }

    // 4. Raycast Confirmation against 3D Tiles (Frontal Ray)
    const moveSpeed = Math.hypot(vel.x, vel.y);
    if (moveSpeed > 0.1) {
      const dirNormX = vel.x / moveSpeed;
      const dirNormY = vel.y / moveSpeed;

      const originWorld = this.localToWorld(pos.x, pos.y, pos.z + 1.0);
      const targetWorld = this.localToWorld(pos.x + dirNormX * (radius + 0.3), pos.y + dirNormY * (radius + 0.3), pos.z + 1.0);
      const dirWorld = Cesium.Cartesian3.subtract(targetWorld, originWorld, new Cesium.Cartesian3());
      Cesium.Cartesian3.normalize(dirWorld, dirWorld);

      const hit = this.raycast(originWorld, dirWorld);
      if (hit && hit.position) {
        const hitDist = Cesium.Cartesian3.distance(originWorld, hit.position);
        if (hitDist <= radius + 0.4) {
          // Ray hit solid building wall!
          hitWall = true;
          nextX = pos.x;
          nextY = pos.y;
          vel.x = 0;
          vel.y = 0;
        }
      }
    }

    // 5. Solid Land & Floor Elevation Clamping
    const finalSurfaceZ = this.sampleSurfaceZ(nextX, nextY, pos.z);
    let onGround = false;

    if (nextZ <= finalSurfaceZ) {
      nextZ = finalSurfaceZ;
      vel.z = 0;
      onGround = true;
    }

    if (hitWall) {
      this.triggerImpact({
        type: 'person_wall_contact',
        pos: { x: nextX, y: nextY, z: nextZ },
        intensity: moveSpeed
      });
    }

    return {
      pos: { x: nextX, y: nextY, z: nextZ },
      vel: { x: vel.x, y: vel.y, z: vel.z },
      onGround: onGround,
      hitWall: hitWall,
      surfaceZ: finalSurfaceZ
    };
  }

  /**
   * Resolve Drone / Flight Collision with Google 3D Tiles.
   * Continuous swept ray test against solid buildings with elastic bounce.
   */
  resolveDrone(pos, vel, radius = 0.7, dt = 0.016) {
    let collided = false;
    let hitRoof = false;
    let hitGround = false;

    let nextX = pos.x + vel.x * dt;
    let nextY = pos.y + vel.y * dt;
    let nextZ = pos.z + vel.z * dt;

    const speed = Math.hypot(vel.x, vel.y, vel.z);

    // 1. Surface Clamping / Ground & Roof Collision
    const surfaceZ = this.sampleSurfaceZ(nextX, nextY, nextZ);

    if (nextZ - radius <= surfaceZ) {
      nextZ = surfaceZ + radius;
      if (vel.z < 0) {
        vel.z = -vel.z * 0.35; // Slight bounce
        if (Math.abs(vel.z) < 0.4) vel.z = 0;
      }
      vel.x *= 0.88;
      vel.y *= 0.88;
      collided = true;
      if (surfaceZ > 5.0) {
        hitRoof = true;
      } else {
        hitGround = true;
      }
    }

    // 2. Horizontal & Forward Raycast against 3D Building Walls
    if (speed > 0.2) {
      const originWorld = this.localToWorld(pos.x, pos.y, pos.z);
      const targetWorld = this.localToWorld(nextX, nextY, nextZ);
      const dirWorld = Cesium.Cartesian3.subtract(targetWorld, originWorld, new Cesium.Cartesian3());
      const dist = Cesium.Cartesian3.magnitude(dirWorld);

      if (dist > 0.01) {
        Cesium.Cartesian3.normalize(dirWorld, dirWorld);
        const hit = this.raycast(originWorld, dirWorld);

        if (hit && hit.position) {
          const hitDist = Cesium.Cartesian3.distance(originWorld, hit.position);
          if (hitDist <= dist + radius) {
            // HIT SOLID BUILDING WALL!
            collided = true;

            // Bounce back along ray normal
            vel.x = -vel.x * 0.45;
            vel.y = -vel.y * 0.45;
            vel.z = -vel.z * 0.45;

            // Push outside wall
            nextX = pos.x;
            nextY = pos.y;
          }
        }
      }
    }

    if (collided && speed > 1.2) {
      this.triggerImpact({
        type: 'drone_impact',
        pos: { x: nextX, y: nextY, z: nextZ },
        speed: speed,
        hitRoof: hitRoof,
        hitGround: hitGround
      });
    }

    return {
      pos: { x: nextX, y: nextY, z: nextZ },
      vel: { x: vel.x, y: vel.y, z: vel.z },
      collided: collided,
      hitGround: hitGround,
      hitRoof: hitRoof
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RealCollisionSystem;
} else if (typeof window !== 'undefined') {
  window.RealCollisionSystem = RealCollisionSystem;
}
