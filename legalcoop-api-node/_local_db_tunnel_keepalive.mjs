import { readFileSync } from 'node:fs';
import net from 'node:net';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('ssh2');

const src = readFileSync(new URL('./check_api.mjs', import.meta.url), 'utf8');
const host = src.match(/host:\s*'([^']+)'/)?.[1];
const username = src.match(/username:\s*'([^']+)'/)?.[1];
const password = src.match(/password:\s*'([^']+)'/)?.[1];

if (!host || !username || !password) {
  throw new Error('Unable to resolve SSH credentials from check_api.mjs');
}

const LOCAL_PORT = Number(process.env.DB_TUNNEL_PORT || 15432);
const REMOTE_HOST = process.env.DB_TUNNEL_REMOTE_HOST || '127.0.0.1';
const REMOTE_PORT = Number(process.env.DB_TUNNEL_REMOTE_PORT || 5432);

let server = null;
let ssh = null;
let reconnectTimer = null;
let connecting = false;

function log(message) {
  console.log(`[db-tunnel] ${message}`);
}

function logError(message) {
  console.error(`[db-tunnel] ${message}`);
}

function closeServer() {
  if (!server) return;
  try {
    server.close();
  } catch {
  }
  server = null;
}

function scheduleReconnect(reason) {
  if (reconnectTimer || connecting) return;
  logError(`reconnect scheduled: ${reason}`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectSsh();
  }, 1000);
}

function bindServer(client) {
  closeServer();
  server = net.createServer((socket) => {
    client.forwardOut(
      socket.remoteAddress || '127.0.0.1',
      socket.remotePort || 0,
      REMOTE_HOST,
      REMOTE_PORT,
      (error, stream) => {
        if (error) {
          socket.destroy(error);
          scheduleReconnect(error.message || 'forwardOut failed');
          return;
        }
        socket.on('error', () => {});
        stream.on('error', () => {});
        socket.pipe(stream).pipe(socket);
      },
    );
  });

  server.on('error', (error) => {
    logError(`server error: ${error.message}`);
    scheduleReconnect(error.message || 'server error');
  });

  server.listen(LOCAL_PORT, '127.0.0.1', () => {
    log(`listening on 127.0.0.1:${LOCAL_PORT} -> ${REMOTE_HOST}:${REMOTE_PORT} via ${host}`);
  });
}

function connectSsh() {
  if (connecting) return;
  connecting = true;

  if (ssh) {
    try {
      ssh.removeAllListeners();
      ssh.end();
    } catch {
    }
  }

  closeServer();
  ssh = new Client();

  ssh.on('ready', () => {
    connecting = false;
    log('ssh ready');
    bindServer(ssh);
  });

  ssh.on('error', (error) => {
    connecting = false;
    logError(`ssh error: ${error.message}`);
    scheduleReconnect(error.message || 'ssh error');
  });

  ssh.on('end', () => {
    connecting = false;
    logError('ssh ended');
    scheduleReconnect('ssh ended');
  });

  ssh.on('close', () => {
    connecting = false;
    logError('ssh closed');
    scheduleReconnect('ssh closed');
  });

  ssh.connect({
    host,
    username,
    password,
    readyTimeout: 30000,
    keepaliveInterval: 10000,
    keepaliveCountMax: 3,
  });
}

connectSsh();