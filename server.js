'use strict';
const express = require('express');
const http = require('http');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');
const pty = require('node-pty');
const { v4: uuidv4 } = require('uuid');

const PORT = process.env.PORT || 3000;
const DOCKER_IMAGE = process.env.DOCKER_IMAGE || 'cipherpath-challenge';
const MAX_SESSIONS = parseInt(process.env.MAX_SESSIONS || '20');
const SESSION_TTL_MS = parseInt(process.env.SESSION_TTL_MS || '2700000');

const FLAGS = {
  flag1: 'CIPHERPATH{ls_-la_reveals_all_hidden_dirs}',
  flag2: 'CIPHERPATH{grep_finds_needles_in_haystacks_2024}',
  flag3: 'CIPHERPATH{suid_privesc_vectors_are_dangerous}',
  bonus: 'CIPHERPATH{bonus_sudo_unlocks_root_files}',
};

const sessions = new Map();
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.json({ ok: true, sessions: sessions.size }));

wss.on('connection', (ws) => {
  if (sessions.size >= MAX_SESSIONS) {
    ws.send(JSON.stringify({ type: 'error', message: 'Lab at capacity.' }));
    ws.close(); return;
  }
  const sessionId = uuidv4();
  console.log('[+] Session: ' + sessionId);

  let ptyProcess;
  try {
    ptyProcess = pty.spawn('docker', [
      'run', '--rm', '-i',
      '--name', 'cipherpath-' + sessionId,
      '--memory', '256m',
      '--memory-swap', '256m',
      '--cpus', '0.5',
      '--pids-limit', '64',
      '--network', 'none',
      '-e', 'TERM=xterm-256color',
      DOCKER_IMAGE,
    ], { name: 'xterm-256color', cols: 80, rows: 24, cwd: '/tmp', env: { ...process.env, TERM: 'xterm-256color' } });
  } catch (err) {
    ws.send(JSON.stringify({ type: 'error', message: 'Failed to start lab. Run: npm run build-image' }));
    ws.close(); return;
  }

  const timer = setTimeout(() => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'timeout', message: '\r\n[Session expired]\r\n' }));
    cleanup(sessionId);
  }, SESSION_TTL_MS);

  sessions.set(sessionId, { ptyProcess, ws, timer, startTime: Date.now(), flags: [] });
  ws.send(JSON.stringify({ type: 'session', sessionId }));

  ptyProcess.onData((data) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'output', data })); });
  ptyProcess.onExit(() => {
    if (ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify({ type: 'exit', message: '\r\n[Session ended]\r\n' })); ws.close(); }
    cleanup(sessionId);
  });

  ws.on('message', (raw) => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === 'input' && ptyProcess) ptyProcess.write(msg.data);
    if (msg.type === 'resize' && ptyProcess && msg.cols && msg.rows) ptyProcess.resize(msg.cols, msg.rows);
    if (msg.type === 'flag') handleFlag(sessionId, msg.flag, ws);
    if (msg.type === 'ping') ws.send(JSON.stringify({ type: 'pong' }));
  });
  ws.on('close', () => { console.log('[-] Disconnected: ' + sessionId); cleanup(sessionId); });
  ws.on('error', () => cleanup(sessionId));
});

function handleFlag(sessionId, submitted, ws) {
  const session = sessions.get(sessionId);
  if (!session) return;
  const trimmed = (submitted || '').trim();
  const key = Object.keys(FLAGS).find(k => FLAGS[k] === trimmed);
  if (!key) { ws.send(JSON.stringify({ type: 'flag-result', correct: false })); return; }
  if (session.flags.includes(key)) { ws.send(JSON.stringify({ type: 'flag-result', correct: true, duplicate: true, key })); return; }
  session.flags.push(key);
  const captured = session.flags.length;
  const total = Object.keys(FLAGS).length;
  ws.send(JSON.stringify({ type: 'flag-result', correct: true, key, captured, total, complete: captured >= total }));
  console.log('[*] Flag: ' + key + ' — ' + sessionId);
}

function cleanup(sessionId) {
  const s = sessions.get(sessionId);
  if (!s) return;
  clearTimeout(s.timer);
  try { s.ptyProcess?.kill(); } catch {}
  sessions.delete(sessionId);
  console.log('[x] Cleaned: ' + sessionId);
}

process.on('SIGINT',  () => { sessions.forEach((_, id) => cleanup(id)); setTimeout(() => process.exit(0), 1000); });
process.on('SIGTERM', () => { sessions.forEach((_, id) => cleanup(id)); setTimeout(() => process.exit(0), 1000); });

server.listen(PORT, () => {
  console.log('\n  CipherPath Lab Server');
  console.log('  URL:   http://localhost:' + PORT);
  console.log('  Image: ' + DOCKER_IMAGE + '\n');
});
