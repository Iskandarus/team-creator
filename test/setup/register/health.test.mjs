import '../../../.kit/kit/scripts/autopilot/test/support/temp.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { afterEach, test } from 'node:test';
import { HEALTH_TIMEOUT_MS, checkRegistration } from '../../../setup/register/health.mjs';

const CHECK_SH = fileURLToPath(new URL('../../../.kit/scripts/add-project/check.sh', import.meta.url));

let server;

afterEach(async () => {
  if (!server) return;
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  server = null;
});

async function standIn(answer) {
  server = createServer(answer);
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return `http://127.0.0.1:${server.address().port}`;
}

const check = (url, options = {}) => checkRegistration({ name: 'book-club', board: 7, settings: { url, token: 'book-club-token', urlVariable: 'BOOKCLUB_AUTOPILOT_URL', tokenVariable: 'BOOKCLUB_AUTOPILOT_TOKEN' }, ...options });

test('the check waits for /health as long as check.sh does', { skip: existsSync(CHECK_SH) ? false : 'no add-project scripts in .kit' }, () => {
  const waits = [...readFileSync(CHECK_SH, 'utf8').matchAll(/curl [^\n]*-m (\d+)/g)].map(([, seconds]) => Number(seconds) * 1000);

  assert.deepEqual(waits, [10000, 10000]);
  assert.equal(HEALTH_TIMEOUT_MS, 10000);
});

test('the check says the service did not answer when /health hangs past its wait, with exit 2', async () => {
  const url = await standIn(() => {});
  const started = Date.now();

  const { code, lines } = await check(url, { timeoutMs: 200 });

  assert.ok(Date.now() - started < 5000, `waited ${Date.now() - started} ms`);
  assert.deepEqual(lines, [`The service did not answer at ${url}.`]);
  assert.equal(code, 2);
});

for (const status of [500, 502, 503]) {
  test(`the check says the service did not answer when /health answers ${status}, with exit 2`, async () => {
    const url = await standIn((request, response) => response.writeHead(status).end());

    const { code, lines } = await check(url);

    assert.deepEqual(lines, [`The service did not answer at ${url}.`]);
    assert.equal(code, 2);
  });
}
