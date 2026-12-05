import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { request } from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { openDatabase } from './database.mjs';
import { createBridge } from './http.mjs';

const profiles = [{ id: 'test-person', display_name: 'Perfil de prueba' }];
const workout = {
  id: 'test-session',
  profile_id: 'test-person',
  performed_at: '2026-11-20',
  title: 'Sesión ficticia de test',
  sets: [{ exercise_name: 'Press de banca', set_order: 1, weight_kg: 60, reps: 8, rir: 2 }],
};
test('la bandeja persiste, deduplica, protege perfiles y detecta revisiones concurrentes', () => {
  const folder = mkdtempSync(join(tmpdir(), 'reptrx-test-'));
  const path = join(folder, 'test.sqlite');
  let db = openDatabase(path);
  try {
    assert.throws(() => db.submit('workout', workout), /desactivada/);
    db.configure(profiles);
    assert.throws(() => db.configure([{ id: 'demo-a', display_name: 'DEMO' }]));
    assert.throws(() => db.submit('workout', { ...workout, profile_id: 'other' }), /autorizado/);
    assert.throws(() => db.submit('workout', { ...workout, performed_at: '2026-02-30' }), /fecha/);
    const first = db.submit('workout', workout);
    assert.equal(first.version, 1);
    assert.equal(db.pending().length, 1);
    assert.equal(db.submit('workout', workout).duplicate, true);
    assert.equal(db.pending().length, 1);
    const correction = db.submit('workout', { ...workout, title: 'Corrección de prueba' });
    assert.equal(correction.version, 2);
    assert.throws(() => db.acknowledge(first.key, first.version), /cambió/);
    assert.equal(db.pending().length, 1);
    db.acknowledge(correction.key, 2);
    assert.equal(db.pending().length, 0);
    db.close();
    db = openDatabase(path);
    assert.equal(db.recent('test-person')[0].state, 'imported');
    db.disable();
    assert.throws(() => db.listProfiles(), /desactivada/);
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
test('API local bloquea otros orígenes y permite leer y confirmar registros', async () => {
  const db = openDatabase(':memory:');
  db.configure(profiles);
  const record = db.submit('workout', workout);
  const server = createBridge(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/chatgpt/`;
  try {
    assert.equal((await fetch(url + 'status')).status, 403);
    assert.equal(
      (
        await fetch(url + 'status', {
          headers: { 'X-REPTRX-Client': '1', Origin: 'https://untrusted.example' },
        })
      ).status,
      403,
    );
    const badHost = await new Promise((resolve, reject) => {
      const req = request(
        url + 'status',
        { headers: { 'X-REPTRX-Client': '1', Host: 'untrusted.example' } },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on('error', reject);
      req.end();
    });
    assert.equal(badHost, 403);
    const headers = { 'X-REPTRX-Client': '1', 'Content-Type': 'application/json' };
    assert.equal((await (await fetch(url + 'inbox', { headers })).json()).items.length, 1);
    assert.equal(
      (
        await fetch(url + 'ack', {
          method: 'POST',
          headers,
          body: JSON.stringify({ key: record.key, version: 99 }),
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await fetch(url + 'ack', {
          method: 'POST',
          headers,
          body: JSON.stringify({ key: record.key, version: 1 }),
        })
      ).status,
      200,
    );
    assert.equal(db.pending().length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
test('MCP real: discovery, perfiles, envío, deduplicación y lectura desde la bandeja', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'reptrx-mcp-'));
  const path = join(folder, 'test.sqlite');
  const db = openDatabase(path);
  db.configure(profiles);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('./mcp.mjs', import.meta.url))],
    env: { ...process.env, REPTRX_DATABASE: path },
    stderr: 'pipe',
  });
  const client = new Client({ name: 'reptrx-integration-test', version: '1.0.0' });
  try {
    await client.connect(transport);
    const tools = await client.listTools();
    assert.equal(tools.tools.length, 4);
    const result = await client.callTool({ name: 'list_profiles', arguments: {} });
    assert.deepEqual(JSON.parse(result.content[0].text).profiles, profiles);
    const sent = await client.callTool({ name: 'submit_workout', arguments: workout });
    assert.equal(sent.isError, undefined);
    assert.equal(JSON.parse(sent.content[0].text).state, 'pending');
    const again = await client.callTool({ name: 'submit_workout', arguments: workout });
    assert.equal(JSON.parse(again.content[0].text).duplicate, true);
    assert.equal(db.pending().length, 1);
    assert.equal(db.pending()[0].payload.workouts[0].title, workout.title);
    assert.ok(db.status().lastToolAt);
    const invalid = await client.callTool({
      name: 'submit_measurement',
      arguments: { id: 'no-values', profile_id: 'test-person', measured_at: '2026-11-20' },
    });
    assert.equal(invalid.isError, true);
    assert.equal(db.pending().length, 1);
    db.disable();
    const paused = await client.callTool({
      name: 'submit_workout',
      arguments: { ...workout, id: 'second' },
    });
    assert.equal(paused.isError, true);
  } finally {
    await client.close();
    await transport.close();
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
