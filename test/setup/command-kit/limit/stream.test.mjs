import { GO, REMOVED, endAll, isRunning, longSetup, notedPids, startSetup } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { git, removeTempFolders } from '../../../support.mjs';
import { statusOf } from '../../kit-check/named-kit.mjs';
import { BRANCH, LOCK } from '../../named-kit/support.mjs';
import { lines, runSetup, setupRecord } from '../../support.mjs';
import { ENV_LOCAL, ENV_TEXT, INSTALLER_LINE, RUN, RUNNING_LINE, commandKit, commandSpec, mergedWithEnv } from '../support.mjs';
import { lineStream } from '../../../../setup/install/command/run/lines.mjs';

after(removeTempFolders);

const STEP = 'kit-install: step one';
const WARNING = 'kit-install: warning one';

test('TC-installer-limit-01 the installer\'s lines reach the setup\'s stdout and stderr while it runs, a line in two pieces as one', async () => {
  const kit = commandKit();
  const project = mergedWithEnv(commandSpec(kit));
  const fake = longSetup('stream');
  const setup = startSetup(project.repo, fake.env, GO);
  try {
    assert.ok(await setup.seen('stdout', STEP, 20000), setup.out.stdout);
    assert.ok(await setup.seen('stderr', WARNING, 20000), setup.out.stderr);
    const installer = fake.pids().find((entry) => entry.installer !== undefined)?.installer;
    assert.equal(isRunning(installer), true);

    fake.release();
    const run = await setup.done;

    assert.equal(run.status, 0, run.stderr);
    const said = lines(run.stdout);
    const at = said.indexOf(RUNNING_LINE);
    assert.deepEqual(said.slice(at, at + 3), [RUNNING_LINE, STEP, INSTALLER_LINE], run.stdout);
    assert.ok(said[at + 3].startsWith(`Installed the kit at v3 of ${kit.url} by its own installer: `), run.stdout);
    assert.equal(said.includes('kit-install: step'), false, run.stdout);
    assert.equal(said.includes(WARNING), false, run.stdout);
    assert.ok(lines(run.stderr).includes(WARNING), run.stderr);
    assert.equal(lines(run.stderr).includes(STEP), false, run.stderr);
  } finally {
    setup.child.kill('SIGKILL');
    endAll(notedPids(fake.pids()));
  }
});

const FLOODS = [
  ['(a) it then exits 0', {}],
  ['(b) it then exits 5', { KIT_INSTALL_CODE: '5' }],
];

for (const [name, extra] of FLOODS) {
  test(`TC-installer-limit-06 an installer that writes 65 MiB to each pipe is neither stopped nor failed for its size: ${name}`, async () => {
    const kit = commandKit();
    const project = mergedWithEnv(commandSpec(kit));
    const { repo, origin, main } = project;
    const fake = longSetup('flood', extra);
    try {
      const run = await runSetup(repo, fake.env, [...GO, '--installer-limit', '60']);

      assert.equal(`${run.stdout}${run.stderr}`.includes('could not start'), false);
      if (extra.KIT_INSTALL_CODE === undefined) {
        assert.equal(run.status, 0, run.stderr.slice(-2000));
        const said = lines(run.stdout);
        assert.ok(said.some((line) => line.startsWith(`Installed the kit at v3 of ${kit.url} by its own installer: `)), run.stdout.slice(-2000));
        assert.ok(said.includes(INSTALLER_LINE));
        assert.ok(git(['diff', '--name-only', 'main', BRANCH], repo).split('\n').includes(LOCK));
        assert.equal(setupRecord(repo)?.kit?.way, 'command');
        return;
      }
      assert.equal(run.status, 1, run.stdout.slice(-2000));
      assert.equal(lines(run.stderr).at(-1), `the kit's installer ${RUN} exited with 5: kit-install: last words${REMOVED}`);
      assert.deepEqual([git(['rev-parse', 'main'], repo), git(['--git-dir', origin, 'rev-parse', 'main'], repo)], [main, main]);
      assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'), ['main']);
      assert.equal(statusOf(repo), '');
      assert.equal(existsSync(join(repo, 'bin')), false);
      assert.equal(readFileSync(join(repo, ENV_LOCAL), 'utf8'), ENV_TEXT);
    } finally {
      endAll(notedPids(fake.pids()));
    }
  });
}

test('the last stderr line kept for the stop and the exit lines is cut to 300 characters, its whole self still handed on', () => {
  const said = [];
  const stream = lineStream((line) => said.push(line));
  const long = `kit-install: ${'x'.repeat(2000)}`;

  stream.push(`${long}\n`);

  assert.deepEqual(said, [long]);
  assert.equal(stream.last(), `${long.slice(0, 297)}...`);
  assert.equal(stream.last().length, 300);
});
