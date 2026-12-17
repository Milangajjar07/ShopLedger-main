'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const projectRoot = path.resolve(__dirname, '..');

test('start command supports missing .env and uses Render PORT with a reachable host', { timeout: 10000 }, async (t) => {
  const packageJson = require('../package.json');
  assert.match(packageJson.scripts.start, /--env-file-if-exists=\.env/);

  const reservation = net.createServer();
  await new Promise((resolve, reject) => {
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', resolve);
  });
  const port = reservation.address().port;
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));

  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-no-env-'));
  assert.equal(fs.existsSync(path.join(cwd, '.env')), false);
  const env = { ...process.env, PORT: String(port) };
  for (const key of ['HOST', 'SHOPLEDGER_ADMIN_TOKEN', 'SHOPLEDGER_DATA_FILE']) delete env[key];
  const child = spawn(process.execPath, [
    '--env-file-if-exists=.env',
    path.join(projectRoot, 'server.js')
  ], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
  child.stderr.setEncoding('utf8').on('data', chunk => { output += chunk; });

  t.after(async () => {
    if (child.exitCode == null) child.kill();
    if (child.exitCode == null) await new Promise(resolve => child.once('exit', resolve));
    fs.rmSync(cwd, { recursive: true, force: true });
  });

  let response;
  for (let attempt = 0; attempt < 40; attempt++) {
    if (child.exitCode != null) break;
    try {
      response = await fetch(`http://127.0.0.1:${port}/api/products`);
      break;
    } catch (error) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  assert.ok(response, `server failed to start: ${output}`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).length, 12);
  assert.match(output, new RegExp(`0\\.0\\.0\\.0:${port}`));
});
