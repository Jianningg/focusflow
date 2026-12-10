import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

// Own, disposable Docker resources only. No production data or credentials.
const image = process.argv[2] || 'focusflow:render-test';
const id = `focusflow-smoke-${randomBytes(5).toString('hex')}`;
const names = { network: id, mongo: `${id}-db`, app: `${id}-app` };
const dockerEnv = { ...process.env };
for (const key of ['DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH']) delete dockerEnv[key];
function docker(...args) {
  return execFileSync('docker', ['--host=unix:///var/run/docker.sock', ...args], {
    env: dockerEnv, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000,
  }).trim();
}
const directory = await mkdtemp(path.join(tmpdir(), 'focusflow-smoke-'));
const envFile = path.join(directory, 'production.env');
const password = randomBytes(24).toString('base64url');
const commonEnv = [
  `MONGODB_URI=mongodb://${names.mongo}:27017/ignored_uri_db`,
  'MONGODB_DB_NAME=focusflow',
  `JWT_SECRET=${randomBytes(48).toString('hex')}`,
  'NODE_ENV=production', 'DEPLOYMENT_PROFILE=free', 'WHISPER_ENABLED=0',
];
let base;
const checks = [];
async function startApp(bootstrap) {
  await writeFile(envFile, [...commonEnv, ...(bootstrap ? ['ADMIN_EMAIL=owner@smoke.invalid', `ADMIN_PASSWORD=${password}`] : [])].join('\n') + '\n', { mode: 0o600 });
  docker('run', '-d', '--name', names.app, '--network', names.network,
    '--memory', '512m', '--cpus', '0.5', '--env-file', envFile,
    '-p', '127.0.0.1::10000', image);
  const binding = docker('port', names.app, '10000/tcp');
  assert.match(binding, /^127\.0\.0\.1:\d+$/);
  base = 'http://' + binding;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(base + '/health', { signal: AbortSignal.timeout(2000) })).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw Error('Production container did not become healthy within 60 seconds');
}
async function api(route, body, token, status = 200, method = body ? 'POST' : 'GET') {
  const response = await fetch(base + '/api/v1' + route, {
    method, signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  assert.equal(response.status, status, `${method} ${route}`);
  return response.json();
}
const login = (email, role) => api('/auth/login', { email, password, role });
try {
  docker('network', 'create', names.network);
  docker('run', '-d', '--name', names.mongo, '--network', names.network, 'mongo:7.0', '--bind_ip_all');
  await startApp(true);
  const health = await (await fetch(base + '/health')).json();
  assert.equal(health.stage, 'production');
  assert.equal(health.database, 'connected');
  assert.equal(health.providers.gemini.status, 'unconfigured');
  for (const route of ['/', '/admin']) {
    const response = await fetch(base + route);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /FocusFlow AI/);
  }
  assert.equal(docker('exec', names.app, 'id', '-u'), '1000');
  assert.match(docker('exec', names.app, 'cat', '/proc/1/status'), /Uid:\s+1000\s+1000\s+1000\s+1000/);
  checks.push('production health, built frontend and admin entry; app runs as uid 1000 under 512 MiB limit');
  const admin = (await login('owner@smoke.invalid', 'admin')).token;
  const initialUsers = (await api('/admin/users', null, admin)).users;
  assert.equal(initialUsers.length, 1);
  assert.equal(initialUsers[0].email, 'owner@smoke.invalid');
  await api('/auth/login', { email: 'admin@focusflow.local', password: 'Admin123!', role: 'admin' }, null, 401);
  await api('/admin/users', { name: '正式教師測試', email: 'teacher@smoke.invalid', password, role: 'teacher' }, admin, 201);
  const student = await api('/auth/register', { name: '正式學生測試', email: 'student@smoke.invalid', password }, null, 201);
  const teacher = (await login('teacher@smoke.invalid', 'teacher')).token;
  const course = (await api('/courses', { title: '部署驗證課程', status: 'published' }, teacher, 201)).course;
  await api(`/courses/${course._id}`, null, student.token, 403);
  await api(`/courses/${course._id}/enrollments`, { email: student.user.email }, teacher);
  await api(`/courses/${course._id}/videos`, {
    title: '人工逐字稿教材', duration: 60, youtubeId: 'AbCdEf12345',
    segments: [{ start: 10, end: 25, text: '資料庫正規化減少重複資料，主鍵唯一識別每一列。' }],
  }, teacher, 201);
  const answer = await api(`/courses/${course._id}/questions`, { question: '資料庫正規化', requestId: id, mode: 'extractive' }, student.token);
  assert.match(answer.message.answer, /未使用生成式 AI/);
  assert.equal(answer.message.citations[0].start, 10);
  await api(`/courses/${course._id}/uploads`, {}, teacher, 503);
  await api('/admin/users', null, student.token, 403);
  checks.push('explicit admin bootstrap; no demo users; three roles; enrollment isolation; extractive answer with real citation; video upload disabled');

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM1sAAAAASUVORK5CYII=', 'base64');
  const form = new FormData();
  form.append('avatar', new Blob([png], { type: 'image/png' }), 'avatar.png');
  assert.equal((await fetch(base + '/api/v1/profile/avatar', { method: 'PUT', headers: { Authorization: `Bearer ${student.token}` }, body: form })).status, 200);
  // Recreate, rather than merely restart: the app filesystem is discarded.
  docker('rm', '-f', names.app);
  await startApp(false);
  assert.equal((await login('owner@smoke.invalid', 'admin')).user.role, 'admin');
  assert.equal((await api('/admin/users', null, admin)).users.length, 3);
  assert.equal((await api(`/courses/${course._id}`, null, student.token)).course.title, '部署驗證課程');
  assert.equal((await api(`/courses/${course._id}/messages`, null, student.token)).messages.length, 1);
  const avatar = await fetch(base + '/api/v1/profile/avatar', { headers: { Authorization: `Bearer ${student.token}` } });
  assert.equal(avatar.status, 200);
  assert.deepEqual(Buffer.from(await avatar.arrayBuffer()), png);
  const dbName = docker('exec', names.mongo, 'mongosh', '--quiet', '--eval', 'db.getSiblingDB("focusflow").users.countDocuments()');
  assert.equal(dbName, '3');
  checks.push('after app recreation without bootstrap credentials: admin password, JWT sessions, chosen database name, course, enrollment, history and private avatar persist in MongoDB');
  await mkdir('artifacts', { recursive: true });
  await writeFile('artifacts/deployment-evidence.json', JSON.stringify({
    verifiedAt: new Date().toISOString(), imageId: docker('image', 'inspect', image, '--format', '{{.Id}}'),
    scope: 'local production image + isolated real MongoDB, not a live Render/Atlas deployment',
    checks, publicHttpsVerified: false,
  }, null, 2) + '\n');
  for (const check of checks) console.log('PASS ' + check);
} finally {
  for (const name of [names.app, names.mongo]) { try { docker('rm', '-f', '-v', name); } catch {} }
  try { docker('network', 'rm', names.network); } catch {}
  await rm(directory, { recursive: true, force: true });
}
