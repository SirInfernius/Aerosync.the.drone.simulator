/**
 * RemoteSync.js - Multi-Transport Synchronization Engine for AeroSync Pro
 * Supports:
 *  1. WebSocket (Primary LAN Wi-Fi / Hotspot)
 *  2. 6-Digit PIN Pairing
 *  3. WebRTC Peer-to-Peer DataChannel (Sub-millisecond UDP direct link)
 *  4. HTTP Fast-Streaming Fallback (Firewall/Cellular data bypass)
 */
class RemoteSync {
  constructor(options = {}) {
    this.role = options.role || 'simulator'; // 'simulator' or 'remote'
    this.room = options.room || 'aerosync-main';
    this.pin = options.pin || this.getPinFromUrl() || null;
    this.wsUrl = options.wsUrl || this.getDefaultWsUrl();

    this.socket = null;
    this.isConnected = false;
    this.activeTransport = 'none'; // 'websocket', 'webrtc', 'http'

    // WebRTC Peer Connection
    this.peerConnection = null;
    this.dataChannel = null;
    this.isWebRtcInitiator = this.role === 'simulator';

    // HTTP Fallback State
    this.httpFallbackTimer = null;
    this.lastHttpSendTime = 0;
    this.sseSource = null;

    // Callbacks
    this.onInputReceived = options.onInputReceived || null;
    this.onTelemetryReceived = options.onTelemetryReceived || null;
    this.onCommandReceived = options.onCommandReceived || null;
    this.onStatusChange = options.onStatusChange || null;
    this.onTransportChange = options.onTransportChange || null;
    this.onPinUpdate = options.onPinUpdate || null;

    this.initWebSocket();
    this.initHttpFallbackStream();
  }

  getPinFromUrl() {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('pin') || null;
  }

  getDefaultWsUrl() {
    if (typeof window === 'undefined') return 'ws://localhost:3000';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host || 'localhost:3000';
    return `${proto}//${host}`;
  }

  // =========================================================================
  // 1. WEBSOCKET TRANSPORT (PRIMARY)
  // =========================================================================
  initWebSocket() {
    try {
      this.socket = new WebSocket(this.wsUrl);

      this.socket.onopen = () => {
        this.isConnected = true;
        this.setTransport('websocket');
        this.sendMessage({
          type: 'hello',
          role: this.role,
          room: this.room,
          pin: this.pin
        });
        if (this.onStatusChange) this.onStatusChange('Connected (WebSocket)', true);

        // Initiate WebRTC P2P negotiation in background
        this.initWebRTC();
      };

      this.socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleIncomingPacket(data);
        } catch (e) {}
      };

      this.socket.onclose = () => {
        if (this.activeTransport === 'websocket') {
          this.setTransport(this.dataChannel && this.dataChannel.readyState === 'open' ? 'webrtc' : 'http');
        }
        if (this.activeTransport === 'http') {
          if (this.onStatusChange) this.onStatusChange('Connected (HTTP Fallback)', true);
        } else {
          this.isConnected = false;
          if (this.onStatusChange) this.onStatusChange('Reconnecting...', false);
        }
        setTimeout(() => this.initWebSocket(), 1800);
      };

      this.socket.onerror = () => {
        // Fall back to HTTP immediately
        if (this.activeTransport !== 'webrtc') {
          this.setTransport('http');
          if (this.onStatusChange) this.onStatusChange('Active (HTTP Stream)', true);
        }
      };
    } catch (err) {
      this.setTransport('http');
      setTimeout(() => this.initWebSocket(), 2000);
    }
  }

  // =========================================================================
  // 2. WEBRTC DIRECT PEER-TO-PEER DATACHANNEL (METHOD 2)
  // =========================================================================
  initWebRTC() {
    if (typeof RTCPeerConnection === 'undefined') return;

    try {
      const config = {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      };

      this.peerConnection = new RTCPeerConnection(config);

      this.peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
          this.sendSignal({
            type: 'candidate',
            candidate: event.candidate,
            target: this.role === 'simulator' ? 'remote' : 'simulator'
          });
        }
      };

      if (this.isWebRtcInitiator) {
        // Simulator creates the DataChannel
        this.dataChannel = this.peerConnection.createDataChannel('aerosync-ctrl', {
          ordered: false,
          maxRetransmits: 0 // UDP-like speed
        });
        this.setupDataChannelEvents(this.dataChannel);

        this.peerConnection.createOffer()
          .then(offer => this.peerConnection.setLocalDescription(offer))
          .then(() => {
            this.sendSignal({
              type: 'offer',
              sdp: this.peerConnection.localDescription,
              target: 'remote'
            });
          })
          .catch(() => {});
      } else {
        // Remote listens for DataChannel
        this.peerConnection.ondatachannel = (event) => {
          this.dataChannel = event.channel;
          this.setupDataChannelEvents(this.dataChannel);
        };
      }
    } catch (e) {
      console.warn('WebRTC P2P Init Notice:', e);
    }
  }

  setupDataChannelEvents(dc) {
    dc.onopen = () => {
      this.setTransport('webrtc');
      this.isConnected = true;
      if (this.onStatusChange) this.onStatusChange('Connected (WebRTC P2P)', true);
    };

    dc.onclose = () => {
      if (this.activeTransport === 'webrtc') {
        this.setTransport(this.socket && this.socket.readyState === WebSocket.OPEN ? 'websocket' : 'http');
      }
    };

    dc.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.handleIncomingPacket(data);
      } catch (_) {}
    };
  }

  sendSignal(signal) {
    // Send signal via WebSocket or HTTP POST fallback
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.sendMessage({ type: 'webrtc_signal', signal });
    } else {
      fetch('/api/webrtc/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signal)
      }).catch(() => {});
    }
  }

  handleWebRtcSignal(signal) {
    if (!this.peerConnection || !signal) return;

    if (signal.type === 'offer' && !this.isWebRtcInitiator) {
      this.peerConnection.setRemoteDescription(new RTCSessionDescription(signal.sdp))
        .then(() => this.peerConnection.createAnswer())
        .then(answer => this.peerConnection.setLocalDescription(answer))
        .then(() => {
          this.sendSignal({
            type: 'answer',
            sdp: this.peerConnection.localDescription,
            target: 'simulator'
          });
        })
        .catch(() => {});
    } else if (signal.type === 'answer' && this.isWebRtcInitiator) {
      this.peerConnection.setRemoteDescription(new RTCSessionDescription(signal.sdp))
        .catch(() => {});
    } else if (signal.type === 'candidate') {
      this.peerConnection.addIceCandidate(new RTCIceCandidate(signal.candidate))
        .catch(() => {});
    }
  }

  // =========================================================================
  // 3. HTTP STREAMING & FAST-POLLING FALLBACK (METHOD 3)
  // =========================================================================
  initHttpFallbackStream() {
    if (this.role === 'remote') {
      // Setup Server-Sent Events (SSE) for telemetry reception if available
      if (typeof EventSource !== 'undefined') {
        try {
          this.sseSource = new EventSource('/api/remote/sse');
          this.sseSource.onmessage = (e) => {
            try {
              const data = JSON.parse(e.data);
              this.handleIncomingPacket(data);
              if (this.activeTransport === 'http') {
                this.isConnected = true;
              }
            } catch (_) {}
          };
          this.sseSource.onerror = () => {
            // Auto-retries natively
          };
        } catch (_) {}
      }
    }
  }

  sendHttpControl(data) {
    const now = performance.now();
    if (now - this.lastHttpSendTime < 35) return; // Cap HTTP POST to 30Hz
    this.lastHttpSendTime = now;

    fetch('/api/remote/control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      keepalive: true
    }).then(res => {
      if (res.ok && this.activeTransport === 'http') {
        this.isConnected = true;
      }
    }).catch(() => {});
  }

  sendHttpCommand(action, value = null) {
    fetch('/api/remote/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, value })
    }).catch(() => {});
  }

  // =========================================================================
  // PACKET HANDLING & DISPATCH
  // =========================================================================
  setTransport(name) {
    if (this.activeTransport !== name) {
      this.activeTransport = name;
      if (this.onTransportChange) this.onTransportChange(name);
    }
  }

  handleIncomingPacket(data) {
    if (!data || typeof data !== 'object') return;

    if (data.type === 'control') {
      const controls = data.controls || data.state || data;
      if (this.onInputReceived) {
        this.onInputReceived(controls);
      }
      const act = data.action || (controls && controls.action);
      const pay = data.payload !== undefined ? data.payload : (controls && controls.payload !== undefined ? controls.payload : data);
      if (act && this.onCommandReceived) {
        this.onCommandReceived(act, pay);
      }
    } else if (data.type === 'telemetry') {
      const telem = data.state || data.telemetry || data;
      if (this.onTelemetryReceived) {
        this.onTelemetryReceived(telem);
      }
    } else if (data.type === 'action' || data.type === 'command') {
      if (this.onCommandReceived) {
        this.onCommandReceived(data.action || data.command, data.value || data.payload || data);
      }
    } else if (data.type === 'webrtc_signal') {
      this.handleWebRtcSignal(data.signal);
    } else if (data.pin && this.onPinUpdate) {
      this.onPinUpdate(data.pin);
    }
  }

  sendInput(controls, action = '') {
    const payload = {
      type: 'control',
      throttle: controls.throttle,
      pitch: controls.pitch,
      roll: controls.roll,
      yaw: controls.yaw,
      armed: controls.armed,
      flightMode: controls.flightMode,
      droneEyeMode: controls.droneEyeMode,
      weather: controls.weather,
      cameraView: controls.cameraView,
      zoomLevel: controls.zoomLevel,
      gimbalPitch: controls.gimbalPitch,
      lightsOn: controls.lightsOn,
      mission: controls.mission,
      action: action,
      seq: controls.seq || 0,
      t: Date.now()
    };

    // Try WebRTC DataChannel first (Fastest P2P UDP)
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      try {
        this.dataChannel.send(JSON.stringify(payload));
        return;
      } catch (_) {}
    }

    // Try WebSocket next (LAN WiFi)
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.sendMessage(payload);
      return;
    }

    // Fallback to HTTP POST stream
    this.sendHttpControl(payload);
  }

  sendTelemetry(state) {
    const payload = { type: 'telemetry', state };
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      try {
        this.dataChannel.send(JSON.stringify(payload));
        return;
      } catch (_) {}
    }
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.sendMessage(payload);
    }
  }

  sendCommand(action, value = null) {
    const payload = { type: 'action', action, value, t: Date.now() };
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      try {
        this.dataChannel.send(JSON.stringify(payload));
      } catch (_) {}
    }
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.sendMessage(payload);
    } else {
      this.sendHttpCommand(action, value);
    }
  }

  sendMessage(data) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(data));
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RemoteSync;
} else if (typeof window !== 'undefined') {
  window.RemoteSync = RemoteSync;
}
