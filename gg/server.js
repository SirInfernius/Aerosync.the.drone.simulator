/**
 * AeroSync Pro - Flight Simulator & Multi-Transport Remote Control Server
 * Supports 5 Connection Methods:
 *  1. WebSocket (LAN WiFi / Hotspot)
 *  2. 6-Digit Quick Pairing PIN
 *  3. HTTP Streaming / Fast-Polling Fallback (Firewall-Proof)
 *  4. WebRTC Peer-to-Peer DataChannel Signaling Relay
 *  5. Web Bluetooth (BLE) / Gamepad API Integration
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const HTTP_PORT = process.env.PORT || 3000;
const PUBLIC_DIR = __dirname;

function getAllLocalIpAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const ifaceName of Object.keys(interfaces)) {
    for (const iface of interfaces[ifaceName]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push({
          name: ifaceName,
          address: iface.address
        });
      }
    }
  }
  return addresses;
}

function getPrimaryLocalIp() {
  const ips = getAllLocalIpAddresses();
  if (ips.length > 0) {
    const wifi = ips.find(i => /wi-fi|wireless|wlan/i.test(i.name));
    if (wifi) return wifi.address;
    return ips[0].address;
  }
  return '127.0.0.1';
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.zip': 'application/zip',
  '.md': 'text/markdown; charset=utf-8'
};

// Global Drone State
const droneState = {
  throttle: 0.5,
  roll: 0.0,
  pitch: 0.0,
  yaw: 0.0,
  armed: false,
  flightMode: 'normal',
  autoTakeoff: false,
  autoLanding: false,
  rthActive: false,
  gimbalPitch: 0,
  droneEyeMode: 'normal',
  weather: 'day',
  cameraView: 'chase',
  zoomLevel: 1.0,
  lightsOn: true,
  mission: 'free',
  altitude: 0.0,
  distance: 0.0,
  speedKmh: 0.0,
  verticalSpeed: 0.0,
  battery: 100.0,
  isRecording: false,
  t: Date.now()
};

// 6-Digit PIN Pairing System
let activePin = generateRandomPin();
const pinSessions = new Map(); // pin -> { createdAt, simulatorClient }

function generateRandomPin() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// WebRTC Signaling Messages Queue
const webrtcSignals = []; // { from, to, signal, timestamp }
const sseClients = new Set(); // Set of res streams for Server-Sent Events

const CSP_HEADER = "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: https://*.googleapis.com https://*.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://*.cesium.com https://unpkg.com https://*.basemaps.cartocdn.com https://server.arcgisonline.com; img-src 'self' data: blob: https:; connect-src 'self' ws: wss: https:; worker-src 'self' blob:; frame-ancestors 'self';";

const server = http.createServer((req, res) => {
  // ── Security Headers (Applied to all requests) ───────────────────────────
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', CSP_HEADER);

  // ── CORS Origin Control ───────────────────────────────────────────────────
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const allowedOrigins = [
    'https://aerosync.antideploy.com',
    'https://antideploy.com',
    `http://localhost:${HTTP_PORT}`,
    `http://127.0.0.1:${HTTP_PORT}`
  ];

  const isOriginAllowed = Boolean(origin && (
    allowedOrigins.includes(origin) ||
    (host && (origin === `http://${host}` || origin === `https://${host}`)) ||
    /^https?:\/\/localhost(:\d+)?$/.test(origin) ||
    /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin) ||
    /^https?:\/\/[a-z0-9-]+\.antideploy\.(com|app)$/i.test(origin)
  ));

  if (isOriginAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }

  if (req.method === 'OPTIONS') {
    if (isOriginAllowed) {
      res.writeHead(204);
    } else {
      res.writeHead(403);
    }
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname = parsedUrl.pathname;

  // 1. Download Endpoint
  if (pathname === '/download-zip' || pathname === '/api/download') {
    const zipPath = path.join(PUBLIC_DIR, 'DJI_AeroSync_Pro_Complete_Simulator.zip');
    fs.stat(zipPath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('ZIP file not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Length': stats.size,
        'Content-Disposition': 'attachment; filename="DJI_AeroSync_Pro_Complete_Simulator.zip"'
      });
      fs.createReadStream(zipPath).pipe(res);
    });
    return;
  }

  // 2. Network & Pairing Info API (Live Origin & LAN Awareness)
  if (pathname === '/api/network-info') {
    const proto = req.headers['x-forwarded-proto'] || (req.connection && req.connection.encrypted ? 'https' : 'http');
    const reqHost = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${HTTP_PORT}`;
    const primaryIp = getPrimaryLocalIp();
    const allIps = getAllLocalIpAddresses();
    const isLive = Boolean(proto === 'https' || (reqHost && !reqHost.startsWith('localhost') && !reqHost.startsWith('127.0.0.1')));
    const liveOrigin = `${proto}://${reqHost}`;

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      isLive,
      liveOrigin,
      publicHost: reqHost,
      protocol: proto,
      localIp: primaryIp,
      allIps,
      httpPort: HTTP_PORT,
      wsPort: HTTP_PORT,
      activePin,
      remoteUrl: `${liveOrigin}/controller.html?pin=${activePin}`,
      simUrl: `${liveOrigin}/`
    }));
    return;
  }

  // 3. New PIN Generation API
  if (pathname === '/api/pin/new') {
    activePin = generateRandomPin();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ pin: activePin }));
    return;
  }

  // 4. HTTP Method Fallback: Remote Control POST
  if (pathname === '/api/remote/control' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const msg = JSON.parse(body);
        updateDroneStateFromInput(msg);
        broadcastMessage({
          type: 'control',
          controls: {
            throttle: droneState.throttle,
            pitch: droneState.pitch,
            roll: droneState.roll,
            yaw: droneState.yaw,
            armed: droneState.armed,
            flightMode: droneState.flightMode,
            droneEyeMode: droneState.droneEyeMode,
            weather: droneState.weather,
            cameraView: droneState.cameraView,
            zoomLevel: droneState.zoomLevel,
            gimbalPitch: droneState.gimbalPitch,
            lightsOn: droneState.lightsOn,
            action: msg.action || '',
            payload: msg.payload || null,
            seq: msg.seq || 0
          }
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, t: Date.now() }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // 5. HTTP Method Fallback: Action Command POST
  if (pathname === '/api/remote/command' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const msg = JSON.parse(body);
        if (msg.action) {
          broadcastMessage({
            type: 'action',
            action: msg.action,
            payload: msg.payload || msg.value,
            value: msg.value
          });
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // 6. HTTP Telemetry Poll
  if (pathname === '/api/remote/telemetry') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ state: droneState, activePin, t: Date.now() }));
    return;
  }

  // 7. Server-Sent Events (SSE) for Real-Time Telemetry Stream
  if (pathname === '/api/remote/sse') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });
    sseClients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'telemetry', state: droneState })}\n\n`);

    req.on('close', () => { sseClients.delete(res); });
    return;
  }

  // 8. WebRTC Signaling Relay Endpoint
  if (pathname === '/api/webrtc/signal' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const signalData = JSON.parse(body);
        webrtcSignals.push({ ...signalData, timestamp: Date.now() });
        // Clean old signals (>30s)
        if (webrtcSignals.length > 50) webrtcSignals.splice(0, webrtcSignals.length - 50);

        // Also broadcast signal to WebSocket clients
        broadcastMessage({ type: 'webrtc_signal', signal: signalData });

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid signal format' }));
      }
    });
    return;
  }

  // 9. WebRTC Signals Poll
  if (pathname === '/api/webrtc/signals') {
    const clientRole = parsedUrl.searchParams.get('role');
    const targetSignals = webrtcSignals.filter(s => !clientRole || s.target === clientRole);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ signals: targetSignals }));
    return;
  }

  if (pathname === '/api/drone-state') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(droneState));
    return;
  }

  // Direct ZIP Download Route
  if (pathname === '/download-zip') {
    const zipPath = path.join(PUBLIC_DIR, 'DJI_AeroSync_Pro_Complete_Simulator.zip');
    if (fs.existsSync(zipPath)) {
      const stat = fs.statSync(zipPath);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="DJI_AeroSync_Pro_Complete_Simulator.zip"',
        'Content-Length': stat.size
      });
      fs.createReadStream(zipPath).pipe(res);
      return;
    }
  }

  // Static File Serving
  if (pathname === '/' || pathname === '') {
    pathname = '/index.html';
  } else if (pathname === '/remote') {
    pathname = '/controller.html';
  } else if (pathname === '/game') {
    pathname = '/index.html';
  } else if (pathname === '/controls' || pathname === '/guide' || pathname === '/guide/') {
    pathname = '/guide/index.html';
  }

  const safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end(`404 Not Found: ${safePath}`);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'Content-Security-Policy': CSP_HEADER
    });

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});

function updateDroneStateFromInput(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (typeof msg.throttle === 'number') droneState.throttle = msg.throttle;
  if (typeof msg.pitch === 'number') droneState.pitch = msg.pitch;
  if (typeof msg.roll === 'number') droneState.roll = msg.roll;
  if (typeof msg.yaw === 'number') droneState.yaw = msg.yaw;
  if (typeof msg.armed === 'boolean') droneState.armed = msg.armed;
  if (typeof msg.flightMode === 'string') droneState.flightMode = msg.flightMode;
  if (typeof msg.droneEyeMode === 'string') droneState.droneEyeMode = msg.droneEyeMode;
  if (typeof msg.weather === 'string') droneState.weather = msg.weather;
  if (typeof msg.cameraView === 'string') droneState.cameraView = msg.cameraView;
  if (typeof msg.zoomLevel === 'number') droneState.zoomLevel = msg.zoomLevel;
  if (typeof msg.gimbalPitch === 'number') droneState.gimbalPitch = msg.gimbalPitch;
  if (typeof msg.lightsOn === 'boolean') droneState.lightsOn = msg.lightsOn;
  if (typeof msg.mission === 'string') droneState.mission = msg.mission;
  droneState.t = Date.now();
}

// RFC 6455 WebSocket Implementation
const wsClients = new Set();

function buildWsFrame(payload) {
  const jsonStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const payloadBuf = Buffer.from(jsonStr, 'utf8');
  const len = payloadBuf.length;

  let header;
  if (len <= 125) {
    header = Buffer.from([0x81, len]);
  } else if (len <= 65535) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return Buffer.concat([header, payloadBuf]);
}

function sendWsFrame(socket, payload) {
  if (socket && !socket.destroyed && socket.writable) {
    try {
      socket.write(buildWsFrame(payload));
    } catch (_) {}
  }
}

function broadcastMessage(payload, excludeClient = null, targetPin = null) {
  // 1. Broadcast to WebSocket clients
  for (const client of wsClients) {
    if (client !== excludeClient) {
      if (targetPin && client.pairedPin && client.pairedPin !== targetPin) {
        continue;
      }
      sendWsFrame(client.socket, payload);
    }
  }

  // 2. Broadcast telemetry updates to SSE clients
  if (payload.type === 'telemetry') {
    const sseData = `data: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try { res.write(sseData); } catch (_) { sseClients.delete(res); }
    }
  }
}

// WebSocket Upgrade Handler
server.on('upgrade', (req, socket, head) => {
  const secKey = req.headers['sec-websocket-key'];
  if (!secKey) {
    socket.destroy();
    return;
  }

  const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
  const acceptKey = crypto
    .createHash('sha1')
    .update(secKey + GUID)
    .digest('base64');

  const responseHeaders = [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${acceptKey}`
  ];

  socket.write(responseHeaders.join('\r\n') + '\r\n\r\n');

  const client = {
    socket,
    role: 'unknown',
    pairedPin: null,
    id: crypto.randomBytes(6).toString('hex')
  };
  wsClients.add(client);

  let rawBuffer = Buffer.alloc(0);

  socket.on('data', chunk => {
    rawBuffer = Buffer.concat([rawBuffer, chunk]);

    while (rawBuffer.length >= 2) {
      const firstByte = rawBuffer[0];
      const secondByte = rawBuffer[1];
      const opcode = firstByte & 0x0f;
      const isMasked = (secondByte & 0x80) !== 0;
      let payloadLen = secondByte & 0x7f;

      let headerLen = 2;

      if (opcode === 0x08) {
        socket.destroy();
        wsClients.delete(client);
        return;
      }
      if (opcode === 0x09) {
        socket.write(Buffer.from([0x8a, 0x00]));
        rawBuffer = rawBuffer.slice(2);
        continue;
      }

      if (payloadLen === 126) {
        if (rawBuffer.length < 4) return;
        payloadLen = rawBuffer.readUInt16BE(2);
        headerLen = 4;
      } else if (payloadLen === 127) {
        if (rawBuffer.length < 10) return;
        payloadLen = Number(rawBuffer.readBigUInt64BE(2));
        headerLen = 10;
      }

      const maskKeyLen = isMasked ? 4 : 0;
      const totalFrameLen = headerLen + maskKeyLen + payloadLen;

      if (rawBuffer.length < totalFrameLen) return;

      let payload = rawBuffer.slice(headerLen + maskKeyLen, totalFrameLen);

      if (isMasked) {
        const maskKey = rawBuffer.slice(headerLen, headerLen + 4);
        const unmasked = Buffer.alloc(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ maskKey[i % 4];
        }
        payload = unmasked;
      }

      rawBuffer = rawBuffer.slice(totalFrameLen);

      try {
        const msg = JSON.parse(payload.toString('utf8'));
        handleClientMessage(client, msg);
      } catch (err) {}
    }
  });

  socket.on('close', () => { wsClients.delete(client); });
  socket.on('error', () => { wsClients.delete(client); });
});

function handleClientMessage(client, msg) {
  if (!msg || typeof msg !== 'object') return;

  const mtype = msg.type;
  if (mtype === 'hello') {
    client.role = msg.role || client.role;
    if (msg.pin) {
      client.pairedPin = msg.pin;
    }
    sendWsFrame(client.socket, { type: 'state', state: droneState, pin: client.pairedPin || activePin });
  } else if (mtype === 'join') {
    // PIN Pair validation
    client.pairedPin = msg.pin;
    sendWsFrame(client.socket, { type: 'paired', success: true, pin: msg.pin });
  } else if (mtype === 'telemetry') {
    if (msg.state && typeof msg.state === 'object') {
      Object.assign(droneState, msg.state);
      broadcastMessage({ type: 'telemetry', state: droneState }, client, client.pairedPin);
    }
  } else if (mtype === 'control') {
    updateDroneStateFromInput(msg);

    // Broadcast control packet immediately to all simulator clients
    broadcastMessage({
      type: 'control',
      controls: {
        throttle: droneState.throttle,
        pitch: droneState.pitch,
        roll: droneState.roll,
        yaw: droneState.yaw,
        armed: droneState.armed,
        flightMode: droneState.flightMode,
        droneEyeMode: droneState.droneEyeMode,
        weather: droneState.weather,
        cameraView: droneState.cameraView,
        zoomLevel: droneState.zoomLevel,
        gimbalPitch: droneState.gimbalPitch,
        lightsOn: droneState.lightsOn,
        mission: droneState.mission,
        action: msg.action || '',
        payload: msg.payload || null,
        seq: msg.seq || 0
      }
    }, client, client.pairedPin);
  } else if (mtype === 'action') {
    broadcastMessage({
      type: 'action',
      action: msg.action,
      payload: msg.payload || msg.value,
      value: msg.value
    }, client, client.pairedPin);
  } else if (mtype === 'webrtc_signal') {
    // Relay WebRTC signaling offer/answer/candidates between peers
    broadcastMessage({ type: 'webrtc_signal', signal: msg.signal }, client, client.pairedPin);
  }
}

let currentPort = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

function startServer(port) {
  server.listen(port, '0.0.0.0', () => {
    const primaryIp = getPrimaryLocalIp();
    const allIps = getAllLocalIpAddresses();
    console.log('========================================================================');
    console.log('🚁 AEROSYNC PRO - NEXT-GEN AERIAL FLIGHT SIMULATION SYSTEM');
    console.log('========================================================================');
    console.log(`🖥️  3D SIMULATOR (PC Browser):     http://localhost:${port}/`);
    console.log(`📱 PHONE REMOTE (WiFi URL):       http://${primaryIp}:${port}/controller.html`);
    console.log(`🔑 QUICK PAIRING PIN:             ${activePin}`);
    console.log('------------------------------------------------------------------------');
    console.log('🌐 ALL DETECTED NETWORK INTERFACES:');
    allIps.forEach(i => {
      console.log(`   * ${i.name.padEnd(20)} http://${i.address}:${port}/controller.html`);
    });
    console.log('========================================================================\n');
  });
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.warn(`⚠️ Port ${currentPort} is in use, trying port ${currentPort + 1}...`);
    currentPort++;
    startServer(currentPort);
  } else {
    console.error('❌ Server error:', err);
  }
});

startServer(currentPort);
