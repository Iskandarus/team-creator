import { ENV_LOCAL, ENV_TEXT, RUN, commandKit, commandProfile, commandSetup, commandSpec, mergedWithEnv, shimCalls } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { commonDir, git, removeTempFolders } from '../../support.mjs';
import { statusOf } from '../kit-check/named-kit.mjs';
import { assertNothingWritten, nameKitInSpecCopy } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup, setupRecord } from '../support.mjs';

after(removeTempFolders);

const GO = ['--run-installer'];
const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';

let kit;
let project;

before(() => {
  kit = commandKit();
  project = mergedWithEnv(commandSpec(kit));
});

const installerCalls = (fake) => shimCalls(fake.shimLog).filter(({ name }) => name === 'kit-install');

test('TC-kit-installer-setup-02 a run without the go prints the installer and its version and changes nothing', async () => {
  const fake = commandSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `The kit is installed by its own installer, which the setup runs only after the owner's go: ${RUN}, at v3 of ${kit.url}. Run the setup again with --run-installer once the owner says go; nothing was changed.`);
  assert.deepEqual(installerCalls(fake), []);
  assertNothingWritten(project, fake);
});

test('TC-kit-installer-setup-02 a kit that is not as its profile describes it stops before the go is asked for, with the flag and without', async () => {
  const file = join(commonDir(project.repo), 'autopilot', 'creator', 'team-spec.json');
  const kept = readFileSync(file, 'utf8');
  const start = { commands: [{ run: './bin/kit.sh', held: 'bin/kit.sh' }, { run: './bin/missing.sh', held: 'bin/missing.sh' }] };
  nameKitInSpecCopy(project.repo, { source: kit.url, ref: 'v3', profile: commandProfile(kit, { capabilities: { ...commandProfile(kit).capabilities, start } }) });
  try {
    for (const args of [[], GO]) {
      const fake = commandSetup();

      const run = await runSetup(project.repo, fake.env, args);

      assert.equal(run.status, 1, run.stdout);
      const said = lines(run.stderr);
      assert.ok(said.includes(`the kit at v3 of ${kit.url} is not as its profile describes it, and nothing was written; it does not hold:`), run.stderr);
      assert.equal(said.at(-1), '- start: bin/missing.sh');
      assert.deepEqual(installerCalls(fake), []);
      assertNothingWritten(project, fake);
    }
  } finally {
    writeFileSync(file, kept);
  }
});

const FAILURES = [
  ['it exits 3 naming what it needs', { KIT_INSTALL_MODE: 'fail', KIT_INSTALL_CODE: '3', KIT_INSTALL_ERROR: 'kit-install: Node 22 or newer is needed' }, {}, (line) => line === `the kit's installer ${RUN} exited with 3: kit-install: Node 22 or newer is needed${REMOVED}`],
  ['it waits for an answer on its input, which the setup closes', { KIT_INSTALL_MODE: 'ask' }, {}, (line) => line === `the kit's installer ${RUN} exited with 1: kit-install: no answer${REMOVED}`],
  ['it is not on PATH', {}, { withoutShims: true }, (line) => line.startsWith(`the kit's installer ${RUN} could not start: `) && line.endsWith(REMOVED)],
];

for (const [name, extra, options, isLine] of FAILURES) {
  test(`TC-kit-installer-setup-04 a failed installer leaves the project as it was and names its exit and its last line: ${name}`, async () => {
    const { repo, origin, main } = project;
    const fake = commandSetup(extra, options);

    const run = await runSetup(repo, fake.env, GO);

    assert.equal(run.status, 1, run.stdout);
    const last = lines(run.stderr).at(-1);
    assert.ok(isLine(last), last);
    assert.deepEqual([git(['rev-parse', 'main'], repo), git(['--git-dir', origin, 'rev-parse', 'main'], repo)], [main, main]);
    assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'), ['main']);
    assert.equal(statusOf(repo), '');
    assert.equal(existsSync(join(repo, 'bin')), false);
    assert.equal(readFileSync(join(repo, ENV_LOCAL), 'utf8'), ENV_TEXT);
    assert.deepEqual(ghCalls(fake.log).filter((call) => call.startsWith('pr create')), []);
    assert.equal(setupRecord(repo)?.kit, undefined);
    assert.deepEqual(fake.left(), []);
  });
}
