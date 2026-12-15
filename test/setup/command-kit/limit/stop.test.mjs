import { GO, REMOVED, endAll, isRunning, longSetup, notedPids, pause } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';
import { git, removeTempFolders } from '../../../support.mjs';
import { statusOf } from '../../kit-check/named-kit.mjs';
import { ghCalls, lines, runSetup, setupRecord } from '../../support.mjs';
import { ENV_LOCAL, RUN, commandKit, commandSpec, mergedWithEnv } from '../support.mjs';

after(removeTempFolders);

const LIMIT = ['--installer-limit', '2'];
const STOPPED = `the kit's installer ${RUN} ran longer than 2 seconds and was stopped: kit-install: waiting for the registry`;
const STOP = `${STOPPED}${REMOVED}`;
const UNCONFIRMED = `${STOPPED}; some of its processes had not ended within 10 s, and the undo ran beside them${REMOVED}`;
const UNCONFIRMED_HOOK = pathToFileURL(join(import.meta.dirname, 'hooks', 'unconfirmed-stop-hook.mjs')).href;

let project;

before(() => {
  project = mergedWithEnv(commandSpec(commandKit()));
});

/** The bytes of each of `paths` in `repo`, null for one that is absent. */
const bytesOf = (repo, paths) => Object.fromEntries(paths.map((path) => [path, existsSync(join(repo, path)) ? readFileSync(join(repo, path)).toString('base64') : null]));

/** Asserts that the stopped run of `fake` on `project` was undone: main of the clone and of origin as they were, one branch, a clean tree, each of `written` as `held` has it, no pull request and no kit in the record. */
function assertUndone({ repo, origin, main }, fake, written, held) {
  assert.deepEqual([git(['rev-parse', 'main'], repo), git(['--git-dir', origin, 'rev-parse', 'main'], repo)], [main, main]);
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'), ['main']);
  assert.equal(statusOf(repo), '');
  assert.deepEqual(bytesOf(repo, written), held);
  assert.equal(held['bin/kit.sh'], null);
  assert.deepEqual(ghCalls(fake.log).filter((call) => call.startsWith('pr create')), []);
  assert.equal(setupRecord(repo)?.kit, undefined);
}

const WRITES = [
  ['(a) it creates bin/kit.sh and changes .env.local', { [ENV_LOCAL]: 'TOKEN_NAME=from-the-installer\n' }],
  ['(b) it rewrites a file of the team, creates an agent and changes CLAUDE.md', { '.claude/settings.json': '{"permissions":{}}\n', '.claude/agents/extra.md': '# Extra\n', 'CLAUDE.md': '# Changed by the kit\n' }],
];

for (const [name, writes] of WRITES) {
  test(`TC-installer-limit-02 an installer that hangs is stopped at the limit and its run undone: ${name}`, async () => {
    const { repo } = project;
    const written = ['bin/kit.sh', ...Object.keys(writes)];
    const held = bytesOf(repo, written);
    const fake = longSetup('hang', { KIT_INSTALL_EXTRA: JSON.stringify(writes) });
    try {
      const started = Date.now();
      const run = await runSetup(repo, fake.env, [...GO, ...LIMIT]);

      assert.ok(Date.now() - started < 120000, `${Date.now() - started} ms`);
      assert.equal(run.status, 1, run.stdout);
      assert.equal(lines(run.stderr).at(-1), STOP);
      assertUndone(project, fake, written, held);
    } finally {
      endAll(notedPids(fake.pids()));
    }
  });
}

const GRANDCHILDREN = [
  ['(a) a plain grandchild', 'plain', false],
  ['(b) a grandchild that ignores SIGTERM', 'stubborn', process.platform === 'win32' && 'elsewhere than Windows only'],
  ['(c) a grandchild started through the shell of the batch file', 'shell', process.platform !== 'win32' && 'on Windows only'],
];

for (const [name, kind, skip] of GRANDCHILDREN) {
  test(`TC-installer-limit-03 the stop ends the installer's whole tree before the setup returns: ${name}`, { skip }, async () => {
    const { repo } = project;
    const fake = longSetup('hang', { KIT_INSTALL_GRANDCHILD: kind });
    try {
      const run = await runSetup(repo, fake.env, [...GO, ...LIMIT]);
      const noted = fake.pids();
      const running = notedPids(noted).filter(isRunning);

      assert.equal(run.status, 1, run.stdout);
      assert.ok(noted.some((entry) => entry.installer !== undefined) && noted.some((entry) => entry.grandchild !== undefined), JSON.stringify(noted));
      assert.deepEqual(running, []);
      await pause(1000);
      assert.equal(existsSync(join(repo, 'grand.log')), false);
      assert.equal(statusOf(repo), '');
    } finally {
      endAll(notedPids(fake.pids()));
    }
  });
}

const UNCONFIRMED_STOPS = [
  ['(a) the stop of the tree reports a process still running after its wait', { NODE_OPTIONS: `--import=${UNCONFIRMED_HOOK}` }, false],
  ['(b) the shell ended before the limit while a process it started holds its output', { KIT_INSTALL_GRANDCHILD: 'holder' }, process.platform !== 'win32' && 'on Windows only'],
];

for (const [name, extra, skip] of UNCONFIRMED_STOPS) {
  test(`TC-installer-limit-07 a stop the setup cannot confirm still undoes the run and says the undo ran beside the tree: ${name}`, { skip }, async () => {
    const { repo } = project;
    const written = ['bin/kit.sh', ENV_LOCAL];
    const held = bytesOf(repo, written);
    const fake = longSetup('hang', { KIT_INSTALL_EXTRA: JSON.stringify({ [ENV_LOCAL]: 'TOKEN_NAME=from-the-installer\n' }), ...extra });
    try {
      const run = await runSetup(repo, fake.env, [...GO, ...LIMIT]);

      assert.equal(run.status, 1, run.stdout);
      assert.equal(lines(run.stderr).at(-1), UNCONFIRMED);
      assertUndone(project, fake, written, held);
    } finally {
      endAll(notedPids(fake.pids()));
    }
  });
}
