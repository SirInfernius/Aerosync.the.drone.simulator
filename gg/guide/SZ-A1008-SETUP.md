# Model SZ-A1008 Wireless Gamepad — Setup & Pairing Guide

## 1. Device Hardware Specifications
- **Model:** SZ-A1008 Wireless Controller
- **Battery Type:** Built-in Rechargeable Lithium-ion (400mAh)
- **Charging Input:** 5V = 400mA (Micro-USB port)
- **Wireless Connectivity:** Bluetooth 4.0 (up to 8 meters range)
- **Wired Connectivity:** Micro-USB to USB-A data cable (Direct USB-HID)
- **Hardware Controls:** Dual 360° analog sticks, 8-way D-Pad, 4 Action buttons (A/B/X/Y), 4 Shoulder triggers (L1/R1/L2/R2), Select, Start, and central HOME button.

---

## 2. Pairing with PC (Windows 10 / 11) via Bluetooth

### Step 1: Put the Controller into Gamepad Pairing Mode
1. Ensure the controller is completely **powered OFF** (if any LED is lit, hold the central **HOME** button for 5 seconds until all LEDs extinguish).
2. Press and hold **`X` + `HOME`** simultaneously for **3 to 4 seconds**.
3. All **4 LED indicator lights** around the HOME button will start flashing rapidly in sequence.

### Step 2: Connect in Windows
1. On your Windows PC, open **Settings** $\rightarrow$ **Bluetooth & devices**.
2. Click **Add device** $\rightarrow$ select **Bluetooth**.
3. When **"Gamepad"**, **"SZ-A1008"**, or **"Wireless Controller"** appears, click to pair.
4. Once paired, **LED 1 will turn solid on**.

> **Tip:** If your Windows PC pairs the device in mouse/media mode, turn it off and hold **`A` + `HOME`** (Android / standard HID Gamepad mode).

---

## 3. Direct Wired USB Connection to PC (Plug & Play)
1. Use any standard Micro-USB to USB-A data cable.
2. Plug into the controller's top 5V=400mA port and connect to a PC USB 2.0/3.0 port.
3. Windows will immediately detect the controller as a standard USB Gamepad.
4. Provides **zero wireless latency** and continuously charges the battery while flying.

---

## 4. Connecting to Mobile Phone with Mount Bracket
1. Attach the included phone clip bracket to the SZ-A1008.
2. Mount your smartphone into the spring-loaded clamp.
3. Turn on pairing mode with **`X` + `HOME`** (or **`A` + `HOME`**).
4. On your phone, turn on Bluetooth and tap **"Gamepad"** to connect.
5. Open `http://<PC-IP>:3000/controller.html` on your phone browser.
6. The phone controller will automatically read the physical sticks & buttons and send real-time commands to the PC simulator!

---

## 5. Drone Control Mappings (Mode 2 FPV Quadcopter)

| Controller Input | Drone Function | Effect |
| :--- | :--- | :--- |
| **Left Stick Vertical** | **Throttle** | Push UP to climb / increase motor thrust; pull DOWN to descend |
| **Left Stick Horizontal** | **Yaw** | Rotate drone heading Left or Right |
| **Right Stick Vertical** | **Pitch** | Push UP to pitch forward; pull DOWN to pitch backward |
| **Right Stick Horizontal** | **Roll** | Tilt drone body to strafe Left or Right |
| **Button A** | **Takeoff / Land** | Auto-takeoff to 1.5m stable hover or initiate soft auto-landing |
| **Button B** | **Return to Home (RTH)** | Autonomous GPS safe climb, heading alignment, and landing |
| **Button X** | **360° Acrobatic Flip** | Instant high-speed acrobatic loop (+50 Aero Points) |
| **Button Y** | **Reset Drone** | Instantly return to launch pad |
| **L1 (Bumper)** | **Cycle Camera View** | Switch Chase $\rightarrow$ FPV Gimbal $\rightarrow$ Drone Eye $\rightarrow$ Top $\rightarrow$ Orbit |
| **R1 (Bumper)** | **Photo Shutter** | Capture high-resolution aerial photo (+25 Aero Points) |
| **L2 (Trigger)** | **Cycle Drone Eye** | Switch Normal $\rightarrow$ Thermal FLIR $\rightarrow$ Night Vision $\rightarrow$ AI Tracking |
| **R2 (Trigger)** | **Record Video** | Start / Stop HD cockpit video recording |
| **Select** | **Turtle Mode** | Self-right inverted quadcopter after hard collision |
| **Start** | **Arm / Disarm Motors** | Emergency start / instant motor kill-switch |
| **D-Pad Left / Right** | **Flight Mode** | Cycle Normal (65 km/h) $\leftrightarrow$ Sport (137 km/h) $\leftrightarrow$ Cinematic |
