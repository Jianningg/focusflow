import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

const input = new URL(process.argv[2] || 'https://focusflow-uil8.onrender.com/');
assert.equal(input.protocol, 'https:', 'Public verification requires HTTPS');
assert.equal(input.username + input.password, '', 'Do not supply credentials in the URL');
const origin = input.origin;
const checks = [];
async function get(path, status, type) {
  const response = await fetch(origin + path, {
    signal: AbortSignal.timeout(60000), redirect: 'error',
  });
  assert.equal(response.status, status, `${path} HTTP status`);
  if (type) assert.match(response.headers.get('content-type') || '', type);
  checks.push({ path, status: response.status });
  return response;
}
// Read-only: never registers users, sends messages or accesses a private session.
const health = await (await get('/health', 200, /application\/json/)).json();
assert.equal(health.database, 'connected');
assert.equal(health.stage, 'production');
for (const route of ['/', '/admin']) {
  const html = await (await get(route, 200, /text\/html/)).text();
  assert.match(html, /FocusFlow AI/);
  const asset = html.match(/src="([^"]+\.js)"/);
  assert.ok(asset, 'Built application JavaScript is referenced');
  assert.ok(asset[1].startsWith('/assets/'), 'Application asset is same-origin');
  await get(asset[1], 200, /javascript/);
}
await get('/api/v1/auth/me', 401, /application\/json/);
await get('/api/v1/courses', 401, /application\/json/);
await writeFile(new URL('../artifacts/public-site-evidence.json', import.meta.url), JSON.stringify({
  verifiedAt: new Date().toISOString(), origin, checks,
  health: { database: health.database, stage: health.stage, providers: health.providers },
  scope: 'Public HTTPS, built client assets, database readiness and unauthenticated access rejection only; no signed-in workflows tested',
}, null, 2) + '\n');
console.log(`PASS ${checks.length} public HTTP checks: ${origin}`);
