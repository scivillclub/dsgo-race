import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { WebSocketServer } from 'ws';
import { spawn, step } from './game.js';

const PORT = Number(process.env.PORT || 3000);
const DATA = process.env.DATA_DIR || new URL('./data', import.meta.url).pathname;
const BOARD = join(DATA, 'records.json');
const COLORS = ['#ff8a3d', '#4a7fe0', '#5fd38d', '#f472b6', '#fbbf24', '#a78bfa', '#22d3ee', '#fca5a5'];
const MAX_PLAYERS = 24;

await mkdir(DATA, { recursive: true });
let records = await readFile(BOARD, 'utf8').then(JSON.parse).catch(() => []);

const page = await readFile(new URL('./public/index.html', import.meta.url));
const server = http.createServer((req, res) => {
  if (req.url !== '/') return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
});

const wss = new WebSocketServer({ server, maxPayload: 512 });
const players = new Map();
let nextId = 1;
const send = (ws, o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
const all = (o) => { for (const ws of players.keys()) send(ws, o); };

wss.on('connection', (ws) => {
  if (players.size >= MAX_PLAYERS) return ws.close(1013, 'full');
  const id = nextId++;
  const car = { ...spawn(id), id, name: `손님${id}`, color: COLORS[id % COLORS.length], alive: true };
  players.set(ws, car);
  send(ws, { t: 'hello', id, records });
  ws.on('pong', () => { car.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => players.delete(ws));
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m?.t === 'keys') car.keys = { up: !!m.up, down: !!m.down, left: !!m.left, right: !!m.right };
    else if (m?.t === 'name' && typeof m.name === 'string') car.name = m.name.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 12) || car.name;
    else if (m?.t === 'ping') send(ws, { t: 'pong', at: m.at });
  });
});

// 1초에 30번 계산, 20번 전송
let last = Date.now();
setInterval(() => {
  const now = Date.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  for (const car of players.values()) {
    const time = step(car, dt, now);
    if (!time) continue;
    records = [...records, { name: car.name, time: Math.round(time * 100) / 100 }].sort((a, b) => a.time - b.time).slice(0, 5);
    writeFile(BOARD, JSON.stringify(records)).catch((e) => console.error(e.message));
    all({ t: 'records', records });
    console.log(`lap ${car.name} ${time.toFixed(2)}s`);
  }
}, 33);
setInterval(() => {
  if (players.size) all({ t: 'state', cars: [...players.values()].map((c) => [c.id, Math.round(c.x), Math.round(c.y), +c.angle.toFixed(2), c.laps, c.name, c.color]) });
}, 50);
// 끊긴 연결 정리, 조용한 연결이 중간에서 잘리지 않게 신호를 보낸다
setInterval(() => {
  for (const [ws, car] of players) { if (!car.alive) ws.terminate(); else { car.alive = false; ws.ping(); } }
}, 30_000);

server.listen(PORT, '0.0.0.0', () => console.log(`race on ${PORT}`));
