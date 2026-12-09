# AeroSync Pro — Flight Physics & Architecture Manual

## 1. 6-DoF Flight Engine & Fixed-Rate Numerical Integration
AeroSync Pro utilizes a 6-Degrees-of-Freedom (6-DoF) quadcopter dynamic model:
- **Numerical Integration:** 120Hz deterministic sub-stepping accumulator. Regardless of whether the rendering pipeline runs at 60 FPS, 120 FPS, or 144 FPS, the internal physics update step is strictly fixed at $\Delta t = 1/120\text{ s}$.
- **Attitude Representation:** Continuous Hamiltonian Quaternions ($\mathbf{q} \in \mathbb{H}$). Quaternions completely avoid Euler angle singularities (Gimbal Lock) when pitching past $\pm 90^\circ$ or tumbling during 360° stunts.
- **Speed & Scale Calibration:** Translation velocity operates at high agility ($44\text{ m/s}$ Normal, $82\text{ m/s}$ Sport) with an authentic speedometer scale calibration formula ($\text{km/h} = \frac{v_{\text{raw}}}{2.6} \times 3.6$) so pilots experience realistic speed sensations while maintaining accurate telemetry.

---

## 2. Flight Profiles
1. **Normal Mode (P-Mode):**
   - Top speed: $65\text{ km/h}$
   - Active GPS hold and auto-level equilibrium (at 50% stick throttle, upward thrust exactly cancels $1.0g$ gravitational acceleration)
   - Max tilt angle: $28^\circ$
2. **Sport Mode (S-Mode):**
   - Top speed: $137\text{ km/h}$
   - Max tilt angle: $55^\circ$
   - High motor torque ($28\text{ rad/s}^2$) for rapid aerobatic maneuvers
3. **Cinematic Mode (C-Mode):**
   - Top speed: $32\text{ km/h}$
   - Heavily dampened inertia curves and smoothed yaw rate for cinematic aerial photography
4. **Manual (Acro Mode):**
   - Direct angular rate control without self-leveling limits

---

## 3. Autonomous Fail-Safe & Multi-Stage RTH
When Return-to-Home (RTH) is initiated:
1. **Climb Phase:** Drone climbs vertically to safe altitude ($45\text{m}$ clearance above local structures).
2. **Alignment Phase:** Drone smoothly rotates its yaw heading toward the home launch pad coordinates.
3. **Cruise Phase:** Drone cruises at optimized return velocity toward home.
4. **Descent & Land Phase:** Upon entering the $1.5\text{m}$ home horizontal cylinder, the drone activates auto-deceleration and touches down at $-1.2\text{ m/s}$, auto-disarming upon ground contact.

---

## 4. Merged Infinite Fusion Metropolis Engine
AeroSync Pro seamlessly merges two source 3D asset worlds into one vast, streamed infinite flight simulator:
- **Central Core (Sector [0, 0]):** Handcrafted Downtown Plaza, Helipad Launchpad, International Airport Runway 09L/27R, Olympic Stadium Arena, Marina Yacht Harbor, Mountain Observatory, Cargo Port, and Quaternius Skyscraper MegaKit.
- **Dynamic Streamed Districts:** Surrounding tiles ($1800\text{m} \times 1800\text{m}$) stream Garry's Mod Bigcity (dense skyscraper core) and City Map (wide road grid) using deterministic procedural seed (`731928`), 44m seam highways with yellow lane markings, green parks, and aerial ring waypoints.
- **Spatial Grid LiDAR & Collision:** All streamed buildings dynamically index into an $O(1)$ spatial hash grid, feeding both physical obstacle collision detection and 3D LiDAR radar.
- **Zero-Latency Unloading:** Distant tiles beyond 3 units are unloaded and dereferenced cleanly, ensuring steady 60+ FPS flight performance.

---

## 5. Credits
- **Pilot & System Architect:** `SHREYASH`
- **CO-Pilot & Development Partner:** `ARJUN MENON`
