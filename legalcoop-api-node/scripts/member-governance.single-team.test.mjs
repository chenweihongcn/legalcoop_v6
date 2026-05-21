import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadEnvFile(path.join(__dirname, '..', '.env'));

const { Pool } = pg;
const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
};

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const equalIndex = line.indexOf('=');
    if (equalIndex <= 0) continue;
    const key = line.slice(0, equalIndex).trim();
    const value = line.slice(equalIndex + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

function issueDirectAccessToken(identity) {
  const secret = String(process.env.JWT_SECRET || '').trim();
  assert.ok(secret && secret.length >= 32, 'JWT_SECRET must be available for single-team member governance regression test');

  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    sub: identity.userId,
    user_id: identity.userId,
    tenant_id: identity.tenantId,
    tenant_slug: identity.tenantSlug || null,
    role_code: identity.roleCode || 'TENANT_TEAM_LEAD',
    display_name: identity.displayName || null,
    tenant_name: identity.tenantName || '',
    entry_type: 'TENANT',
    login_type: 'PASSWORD',
    must_reset_password: false,
    iat: nowSec,
    exp: nowSec + 3600,
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

function buildHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function requestJson(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, options);
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { rawText: text };
  }
  return { response, data, text };
}

async function findFreePort() {
  return await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close((error) => {
        if (error) reject(error);
        else resolve(port);
      });
    });
    server.on('error', reject);
  });
}

async function waitForServerReady(baseUrl, timeoutMs, getOutput) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(`${baseUrl}/api/tenant/users`);
      if ([200, 401].includes(response.status)) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`server did not become ready in ${timeoutMs}ms\n${getOutput()}`);
}

async function startServer() {
  const port = await findFreePort();
  const cwd = path.join(__dirname, '..');
  let output = '';
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd,
    env: {
      ...process.env,
      PORT: String(port),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => {
    output += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    output += chunk.toString();
  });
  await waitForServerReady(`http://127.0.0.1:${port}`, 30000, () => output);
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    child,
  };
}

async function resolveAdminIdentity(pool) {
  const { rows } = await pool.query(
    `SELECT tu.user_id,
            tu.tenant_id,
            tu.display_name,
            tu.login_name,
            tu.role_code,
            t.slug AS tenant_slug,
            t.name AS tenant_name
       FROM tenant_app.tenant_users tu
       JOIN platform_app.tenants t ON t.id = tu.tenant_id
      WHERE tu.status = 'ACTIVE'
        AND COALESCE(t.status, 'ACTIVE') = 'ACTIVE'
      ORDER BY CASE WHEN LOWER(COALESCE(tu.login_name, '')) = 'admin' THEN 0 ELSE 1 END,
               tu.created_at ASC
      LIMIT 1`
  );
  assert.ok(rows.length > 0, 'no active tenant admin candidate found for single-team member governance regression test');
  return {
    userId: rows[0].user_id,
    tenantId: rows[0].tenant_id,
    displayName: rows[0].display_name || rows[0].login_name || rows[0].user_id,
    tenantSlug: rows[0].tenant_slug || null,
    tenantName: rows[0].tenant_name || '',
    roleCode: rows[0].role_code || 'TENANT_TEAM_LEAD',
  };
}

test('rejects legacy multi-team endpoints and requires member archives in single-team mode', async () => {
  const pool = new Pool(DB_CONFIG);
  let server = null;

  try {
    server = await startServer();
    const adminIdentity = await resolveAdminIdentity(pool);
    const token = issueDirectAccessToken(adminIdentity);

    const createMemberResult = await requestJson(server.baseUrl, '/api/tenant/users', {
      method: 'POST',
      headers: buildHeaders(token),
      body: JSON.stringify({
        displayName: `single-team-${Date.now()}`,
        loginName: `single_team_${Date.now().toString(36)}`,
        password: 'member123',
        orgRoleCode: 'TENANT_EXEC_LAWYER',
      }),
    });
    assert.equal(createMemberResult.response.status, 400, `create user without profile should fail: ${createMemberResult.text}`);
    assert.match(createMemberResult.text, /成员档案必填/, 'create user without profile should mention required member archive');

    const listTeamsResult = await requestJson(server.baseUrl, '/api/tenant/teams', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(listTeamsResult.response.status, 409, `list teams should be blocked in single-team mode: ${listTeamsResult.text}`);
    assert.match(listTeamsResult.text, /单团队模型/, 'list teams should explain the single-team restriction');

    const createTeamResult = await requestJson(server.baseUrl, '/api/tenant/teams', {
      method: 'POST',
      headers: buildHeaders(token),
      body: JSON.stringify({
        teamName: `single-team-${Date.now()}`,
        teamCode: `SINGLE_${Date.now().toString(36).toUpperCase()}`,
      }),
    });
    assert.equal(createTeamResult.response.status, 409, `create team should be blocked in single-team mode: ${createTeamResult.text}`);
    assert.match(createTeamResult.text, /单团队模型/, 'create team should explain the single-team restriction');

    const updateMembersResult = await requestJson(server.baseUrl, '/api/tenant/teams/TEAM-LEGACY/members', {
      method: 'PUT',
      headers: buildHeaders(token),
      body: JSON.stringify({
        members: [
          { userId: adminIdentity.userId, teamRank: 'PARTNER', isTeamLead: true },
        ],
      }),
    });
    assert.equal(updateMembersResult.response.status, 409, `team member sync should be blocked in single-team mode: ${updateMembersResult.text}`);
    assert.match(updateMembersResult.text, /单团队模型/, 'team member sync should explain the single-team restriction');
  } finally {
    await pool.end();
    if (server?.child && !server.child.killed) {
      server.child.kill();
    }
  }
});