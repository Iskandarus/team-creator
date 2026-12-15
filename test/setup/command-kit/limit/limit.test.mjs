import { GO, REMOVED } from './support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { git, removeTempFolders } from '../../../support.mjs';
import { statusOf } from '../../kit-check/named-kit.mjs';
import { BRANCH, LOCK } from '../../named-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';
import { INSTALLER_LINE, RUN, RUNNING_LINE, commandKit, commandSetup, commandSpec, mergedWithEnv, shimCalls } from '../support.mjs';

after(removeTempFolders);

let kit;
let project;

before(() => {
  kit = commandKit();
  project = mergedWithEnv(commandSpec(kit));
});

for (const value of ['0', '-1', 'abc', '']) {
  test(`TC-installer-limit-04 a limit that is not a number above 0 is refused before the installer runs: "${value}"`, async () => {
    const { repo } = project;
    const fake = commandSetup();

    const run = await runSetup(repo, fake.env, [...GO, '--installer-limit', value]);

    assert.equal(run.status, 1, run.stdout);
    assert.equal(lines(run.stderr).at(-1), `--installer-limit takes a number of seconds above 0, not "${value}"; nothing was changed.`);
    assert.deepEqual(shimCalls(fake.shimLog), []);
    assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'), ['main']);
    assert.equal(statusOf(repo), '');
  });
}

for (const [name, limit] of [['with --installer-limit 600', ['--installer-limit', '600']], ['with no --installer-limit', []]]) {
  test(`TC-installer-limit-05 an installer that exits at once installs the kit and leaves no timer behind: ${name}`, async () => {
    const quick = mergedWithEnv(commandSpec(kit));
    const fake = commandSetup();
    const started = Date.now();

    const run = await runSetup(quick.repo, fake.env, [...GO, ...limit]);

    assert.ok(Date.now() - started < 120000, `${Date.now() - started} ms`);
    assert.equal(run.status, 0, run.stderr);
    const said = lines(run.stdout);
    const at = said.indexOf(RUNNING_LINE);
    assert.deepEqual(said.slice(at, at + 2), [RUNNING_LINE, INSTALLER_LINE], run.stdout);
    assert.ok(said[at + 2].startsWith(`Installed the kit at v3 of ${kit.url} by its own installer: `), run.stdout);
    assert.ok(git(['diff', '--name-only', 'main', BRANCH], quick.repo).split('\n').includes(LOCK));
  });
}

test('TC-installer-limit-05 an installer that exits 3 within the limit names its exit, not the stop', async () => {
  const fake = commandSetup({ KIT_INSTALL_MODE: 'fail', KIT_INSTALL_CODE: '3', KIT_INSTALL_ERROR: 'kit-install: Node 22 or newer is needed' });

  const run = await runSetup(project.repo, fake.env, [...GO, '--installer-limit', '600']);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `the kit's installer ${RUN} exited with 3: kit-install: Node 22 or newer is needed${REMOVED}`);
  assert.equal(statusOf(project.repo), '');
});
