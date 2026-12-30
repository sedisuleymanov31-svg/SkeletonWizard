const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const rooms = new Map();
const MAX_PLAYERS = 4;

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function roomPlayers(room) {
  const ids = rooms.get(room) || new Set();
  return [...ids].map(ws => ws.player).filter(Boolean);
}
function broadcast(room, data, except) {
  const ids = rooms.get(room);
  if (!ids) return;
  for (const client of ids) if (client !== except) send(client, data);
}
function cleanNumber(value, fallback = 0, min = -500, max = 500) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname !== '/' && pathname !== '/index.html') {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }
  fs.readFile(path.join(ROOT, 'index.html'), (err, body) => {
    if (err) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Could not load index.html');
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(body);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', ws => {
  ws.player = null;
  ws.lastStateAt = 0;
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return send(ws, { type: 'error', message: 'Invalid message.' }); }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      if (ws.player) return;
      const room = String(msg.room || 'FOREST1').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'FOREST1';
      const name = String(msg.name || 'Wizard').replace(/[<>\u0000-\u001f]/g, '').slice(0, 16) || 'Wizard';
      if (!rooms.has(room)) rooms.set(room, new Set());
      const members = rooms.get(room);
      if (members.size >= MAX_PLAYERS) {
        send(ws, { type: 'error', message: 'This room is full (maximum 4 players).' });
        return ws.close(4001, 'Room full');
      }
      const id = require('node:crypto').randomUUID();
      ws.player = { id, name, room, x: 0, z: 9, y: 0, yaw: Math.PI, casting: false, shield: false, map: 'forest' };
      members.add(ws);
      send(ws, { type: 'welcome', id, room, players: roomPlayers(room).filter(p => p.id !== id) });
      broadcast(room, { type: 'notice', message: `${name} joined the Forest room.` }, ws);
      return;
    }

    if (!ws.player) return send(ws, { type: 'error', message: 'Join a room first.' });
    const p = ws.player;
    if (msg.type === 'state') {
      const now = Date.now();
      if (now - ws.lastStateAt < 35) return;
      ws.lastStateAt = now;
      p.x = cleanNumber(msg.x); p.z = cleanNumber(msg.z); p.y = cleanNumber(msg.y, 0, 0, 50);
      p.yaw = cleanNumber(msg.yaw, 0, -100, 100);
      p.casting = !!msg.casting; p.shield = !!msg.shield;
      p.map = msg.map === 'forest' ? 'forest' : 'other';
    } else if (msg.type === 'spell') {
      // This starter relays visual projectiles only; server-authoritative damage is a later step.
      broadcast(p.room, {
        type: 'spell', from: p.id,
        kind: msg.kind === 'water' ? 'water' : 'fire',
        x: cleanNumber(msg.x), y: cleanNumber(msg.y, 1, 0, 100), z: cleanNumber(msg.z),
        vx: cleanNumber(msg.vx, 0, -100, 100), vy: cleanNumber(msg.vy, 0, -100, 100), vz: cleanNumber(msg.vz, 0, -100, 100)
      }, ws);
    }
  });

  ws.on('close', () => {
    if (!ws.player) return;
    const { room, name } = ws.player;
    const members = rooms.get(room);
    if (members) {
      members.delete(ws);
      broadcast(room, { type: 'notice', message: `${name} left the room.` });
      if (members.size === 0) rooms.delete(room);
    }
  });
});

setInterval(() => {
  for (const [room] of rooms) {
    const players = roomPlayers(room);
    broadcast(room, { type: 'snapshot', players });
  }
}, 50);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Skeleton Wizard multiplayer server listening on port ${PORT}`);
});
