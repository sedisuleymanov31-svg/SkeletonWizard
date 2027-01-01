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
      ws.player = { id, name, room, x: 0, z: 9, y: 0, yaw: Math.PI, casting: false, hp: 500, act: 0, safe: Date.now() + 3000, last: {}, shield: false, map: 'forest' };
      members.add(ws);
      send(ws, { type: 'welcome', id, room, players: [] });
      broadcast(room, { type: 'notice', message: `${name} joined the Forest room.` }, ws);
      return;
    }

    if (!ws.player) return send(ws, { type: 'error', message: 'Join a room first.' });
    const p = ws.player;
    if (msg.type === 'state') {
      const now = Date.now();
      if (now - ws.lastStateAt < 35) return;
      ws.lastStateAt = now;
      if (p.hp <= 0) return;
      p.act = cleanNumber(msg.act, 0, 0, 3);
      p.x = cleanNumber(msg.x); p.z = cleanNumber(msg.z); p.y = cleanNumber(msg.y, 0, 0, 50);
      p.yaw = cleanNumber(msg.yaw, 0, -100, 100);
      p.casting = !!msg.casting; p.shield = !!msg.shield;
      p.map = msg.map === 'forest' ? 'forest' : 'other';
    } else if (msg.type === 'spell') {
      cast(p, msg);
    } else if (msg.type === 'mob') {
      damage(p, cleanNumber(msg.n, 0, 0, 100), 'mob');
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

const CFG={hp:500,dmg:{fire:25,water:18,heavy:45,breath:8},cd:{fire:250,water:250,heavy:700},speed:{fire:24,water:24,heavy:20}};
const live=p=>p.map==='forest'&&p.hp>0&&Date.now()>p.safe;
function damage(t,n,from){if(!live(t))return;if(t.shield){n=0}t.hp=Math.max(0,t.hp-n);broadcast(t.room,{type:'hp',id:t.id,hp:t.hp,from,blocked:!n});
  if(!t.hp)setTimeout(()=>{t.hp=CFG.hp;t.x=0;t.z=9;t.y=0;t.safe=Date.now()+3000;broadcast(t.room,{type:'respawn',id:t.id,hp:t.hp})},3000)}
const shots=[];let nextShot=1;
function cast(p,m){const now=Date.now(),k=Object.hasOwn(CFG.cd,m.kind)?m.kind:'fire';if(p.map!=='forest'||p.hp<=0||p.shield||now-(p.last[k]||0)<CFG.cd[k])return;
  const d=[m.vx,m.vy,m.vz].map(v=>cleanNumber(v)),l=Math.hypot(...d),o=[cleanNumber(m.x),cleanNumber(m.y,1,0,60),cleanNumber(m.z)];if(!l||Math.hypot(o[0]-p.x,o[2]-p.z)>4)return;p.last[k]=now;
  const s={id:nextShot++,cid:Number(m.cid)||0,room:p.room,from:p.id,kind:k,p:o,v:d.map(v=>v/l*CFG.speed[k]),age:0};shots.push(s);broadcast(p.room,{type:'shot',shot:s})}
function tick(){const dt=.05;
  for(let i=shots.length-1;i>=0;i--){const s=shots[i],a=s.p,b=a.map((v,j)=>v+s.v[j]*dt);let hit=null;
    for(const t of roomPlayers(s.room)){if(t.id===s.from||!live(t))continue;const ab=b.map((v,j)=>v-a[j]),c=[t.x,t.y+1.2,t.z],u=Math.max(0,Math.min(1,ab.reduce((n,v,j)=>n+v*(c[j]-a[j]),0)/ab.reduce((n,v)=>n+v*v,0)));
      const q=a.map((v,j)=>v+ab[j]*u-c[j]);if(Math.hypot(q[0],q[2])<.8&&Math.abs(q[1])<1.4){hit=t;break}}
    s.p=b;s.age+=dt;if(hit)damage(hit,CFG.dmg[s.kind],s.from);
    if(hit||s.age>2||Math.abs(b[0])>90||Math.abs(b[2])>90||b[1]<0){shots.splice(i,1);broadcast(s.room,{type:'end',id:s.id,cid:s.cid,from:s.from,p:b})}}
  for(const room of rooms.keys()){const all=roomPlayers(room);
    for(const p of all){if(p.act!==3||p.map!=='forest'||p.hp<=0||p.shield||Date.now()-(p.burn||0)<200)continue;p.burn=Date.now();
      for(const t of all){if(t===p)continue;const dx=t.x-p.x,dz=t.z-p.z,l=Math.hypot(dx,dz);if(l<7&&Math.abs(t.y-p.y)<3&&(l<1||(dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))/l>.85))damage(t,CFG.dmg.breath,p.id)}}
    broadcast(room,{type:'snapshot',t:Date.now(),players:all.map(({last,burn,safe,...p})=>p)})}}
setInterval(tick,50);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Skeleton Wizard multiplayer server listening on port ${PORT}`);
});
