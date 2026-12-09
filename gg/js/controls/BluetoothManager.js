/**
 * BluetoothManager.js - Professional Web Bluetooth API & BLE Drone Controller Manager
 * Enables direct browser-to-hardware Bluetooth Low Energy pairing with physical
 * RC Transmitters, Gamepads, ESP32/Arduino Remotes, and Smartphone BLE Controllers.
 */
class BluetoothManager {
  constructor(options = {}) {
    this.device = null;
    this.server = null;
    this.rxCharacteristic = null;
    this.txCharacteristic = null;
    this.isConnected = false;
    this.deviceName = 'Disconnected';
    this.rssi = -45; // dBm estimate

    // Standard & Custom BLE Drone / UART Services
    this.NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
    this.NUS_RX_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
    this.NUS_TX_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

    // Callbacks
    this.onStateChange = options.onStateChange || null; // (isConnected, deviceName) => {}
    this.onDataReceived = options.onDataReceived || null; // (controls) => {}
    this.onError = options.onError || null;
  }

  isSupported() {
    return typeof navigator !== 'undefined' && !!navigator.bluetooth;
  }

  async connect() {
    if (!this.isSupported()) {
      const err = new Error('Web Bluetooth API is not supported in this browser. Please use Chrome, Edge, or a WebBluetooth-compatible browser on HTTPS / Localhost.');
      if (this.onError) this.onError(err);
      throw err;
    }

    try {
      // Request device with popular drone & gamepad BLE service profiles
      this.device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          'generic_access',
          'battery_service',
          'human_interface_device',
          0xFFE0, // HM-10 / CC2541 Serial
          0x1812, // HID Service
          this.NUS_SERVICE_UUID // Nordic UART
        ]
      });

      this.deviceName = this.device.name || 'BLE Drone Remote';

      this.device.addEventListener('gattserverdisconnected', () => {
        this.isConnected = false;
        this.deviceName = 'Disconnected';
        if (this.onStateChange) this.onStateChange(false, 'Disconnected');
      });

      // Connect to GATT Server
      this.server = await this.device.gatt.connect();
      this.isConnected = true;

      if (this.onStateChange) {
        this.onStateChange(true, this.deviceName);
      }

      // Discover notification characteristics
      await this.discoverServices();
      return true;
    } catch (error) {
      this.isConnected = false;
      if (this.onError) this.onError(error);
      throw error;
    }
  }

  async discoverServices() {
    try {
      const services = await this.server.getPrimaryServices();
      for (const service of services) {
        const characteristics = await service.getCharacteristics();
        for (const char of characteristics) {
          if (char.properties.notify || char.properties.indicate) {
            await char.startNotifications();
            char.addEventListener('characteristicvaluechanged', (e) => {
              this.handleIncomingData(e.target.value);
            });
            this.rxCharacteristic = char;
          }
          if (char.properties.write || char.properties.writeWithoutResponse) {
            this.txCharacteristic = char;
          }
        }
      }
    } catch (e) {
      console.log('BLE characteristic notification note:', e);
    }
  }

  handleIncomingData(dataView) {
    if (!dataView || dataView.byteLength < 4) return;

    try {
      // Protocol A: 4-byte raw normalized array [Throttle, Yaw, Pitch, Roll]
      if (dataView.byteLength === 4) {
        const rawThr = dataView.getUint8(0) / 255.0;
        const rawYaw = (dataView.getUint8(1) - 128) / 128.0;
        const rawPit = (dataView.getUint8(2) - 128) / 128.0;
        const rawRol = (dataView.getUint8(3) - 128) / 128.0;

        if (this.onDataReceived) {
          this.onDataReceived({
            throttle: Math.max(0, Math.min(1, rawThr)),
            yaw: Math.max(-1, Math.min(1, rawYaw)),
            pitch: Math.max(-1, Math.min(1, rawPit)),
            roll: Math.max(-1, Math.min(1, rawRol))
          });
        }
      } 
      // Protocol B: JSON String packet (over Nordic UART)
      else {
        const decoder = new TextDecoder('utf-8');
        const text = decoder.decode(dataView);
        if (text.startsWith('{') && text.endsWith('}')) {
          const json = JSON.parse(text);
          if (this.onDataReceived) this.onDataReceived(json);
        }
      }
    } catch (err) {
      // Parsing fallback
    }
  }

  async sendTelemetry(telemetryObj) {
    if (!this.isConnected || !this.txCharacteristic) return;
    try {
      const encoder = new TextEncoder();
      const payload = encoder.encode(JSON.stringify(telemetryObj));
      await this.txCharacteristic.writeValueWithoutResponse(payload);
    } catch (e) {}
  }

  disconnect() {
    if (this.device && this.device.gatt && this.device.gatt.connected) {
      this.device.gatt.disconnect();
    }
    this.isConnected = false;
    this.deviceName = 'Disconnected';
    if (this.onStateChange) this.onStateChange(false, null);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = BluetoothManager;
} else if (typeof window !== 'undefined') {
  window.BluetoothManager = BluetoothManager;
}
