import { ENV_LOCAL, ENV_TEXT, INSTALLED, INSTALLER_LINE, OUTSIDE, OUTSIDE_LINE, RUN, RUNNING_LINE, commandKit, commandProfile, commandSetup, commandSpec, mergedWithEnv, shimCalls } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { git, removeTempFolders } from '../../support.mjs';
import { noGo } from '../../../setup/install/command/installer.mjs';
import { bytesAt, sha256 } from '../copied-kit/support.mjs';
import { BRANCH, LOCK } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const GO = ['--run-installer'];
const PULL = 'https://github.com/example/csvtidy/pull/1';

let first;

/** The fixture set up once with the go: the kit, the project, the stand-in gh and the shims, and the run. */
const setUpOnce = () => (first ??= (async () => {
  const kit = commandKit();
  const project = mergedWithEnv(commandSpec(kit));
  const fake = commandSetup();
  return { kit, project, fake, run: await runSetup(project.repo, fake.env, GO) };
})());

test('TC-kit-installer-setup-01 the kit is installed by its own installer once, after the go, and its files alone are committed with their lock', async () => {
  const { kit, project, fake, run } = await setUpOnce();
  const { repo, origin, main } = project;

  assert.equal(run.status, 0, run.stderr);
  const installs = shimCalls(fake.shimLog).filter(({ name }) => name === 'kit-install');
  assert.equal(installs.length, 1);
  assert.deepEqual(installs[0].argv, ['v3', '--yes']);
  assert.equal(realpathSync.native(installs[0].cwd), realpathSync.native(repo));
  const said = lines(run.stdout);
  assert.ok(said.indexOf(RUNNING_LINE) !== -1 && said.indexOf(RUNNING_LINE) < said.indexOf(INSTALLER_LINE), run.stdout);
  assert.equal(git(['rev-list', '--count', `main..${BRANCH}`], repo), '1');
  assert.deepEqual(git(['diff', '--name-only', 'main', BRANCH], repo).split('\n').sort(), ['.claude/skills/kit/SKILL.md', LOCK, 'bin/kit.sh', 'tasks.md']);
  const files = Object.fromEntries(Object.keys(INSTALLED).sort().map((path) => [path, sha256(Buffer.from(INSTALLED[path]))]));
  assert.equal(String(bytesAt(repo, BRANCH, LOCK)), `${JSON.stringify({ source: kit.url, tag: 'v3', commit: kit.commit, files }, null, 2)}\n`);
  assert.equal(readFileSync(join(repo, ENV_LOCAL), 'utf8'), ENV_TEXT);
  assert.equal(git(['ls-tree', '-r', '--name-only', BRANCH, '--', ENV_LOCAL], repo), '');
  assert.equal(git(['ls-files', '--', ENV_LOCAL], repo), '');
  assert.deepEqual(ghCalls(fake.log).filter((call) => call.startsWith('pr create')).length, 1);
  assert.equal(fake.model().pulls.length, 1);
  assert.ok(fake.model().pulls[0].body.includes(RUN) && fake.model().pulls[0].body.includes(kit.commit), fake.model().pulls[0].body);
  assert.deepEqual([git(['rev-parse', 'main'], repo), git(['--git-dir', origin, 'rev-parse', 'main'], repo)], [main, main]);

  const again = await runSetup(repo, fake.env, GO);

  assert.equal(again.status, 0, again.stderr);
  assert.equal(shimCalls(fake.shimLog).filter(({ name }) => name === 'kit-install').length, 1);
  assert.ok(lines(again.stdout).includes(`The kit's pull request is open: ${PULL}`), again.stdout);
});

test('TC-kit-installer-setup-03 the steps outside the project are printed before any install and never run: the kit of its own installer', async () => {
  const { fake, run } = await setUpOnce();

  assert.equal(run.status, 0, run.stderr);
  const said = lines(run.stdout);
  const at = said.indexOf(OUTSIDE_LINE);
  assert.notEqual(at, -1, run.stdout);
  assert.equal(said[at + 1], `- ${OUTSIDE}`);
  assert.ok(at < said.indexOf(RUNNING_LINE), run.stdout);
  assert.deepEqual(shimCalls(fake.shimLog).filter(({ name }) => name === 'uv'), []);
});

test("a file the installer created takes the mode of the kit's tree, and one a command of the profile runs is executable, with core.fileMode false", async () => {
  const project = mergedWithEnv(commandSpec(commandKit({ running: ['tasks.md'] })));
  git(['config', 'core.fileMode', 'false'], project.repo);
  const fake = commandSetup();

  const run = await runSetup(project.repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  git(['switch', '-q', BRANCH], project.repo);
  const modeOf = (path) => git(['ls-files', '-s', '--', path], project.repo).split(' ')[0];
  assert.deepEqual(['bin/kit.sh', 'tasks.md', '.claude/skills/kit/SKILL.md'].map(modeOf), ['100755', '100755', '100644']);
});

test("a file the installer made executable that the kit's tree holds as one that does not run is committed as one that does not run", async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const fake = commandSetup({ KIT_INSTALL_CHMOD: JSON.stringify(['tasks.md']) });

  const run = await runSetup(project.repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(git(['ls-tree', BRANCH, '--', 'tasks.md'], project.repo).split(' ')[0], '100644');
  assert.equal(git(['ls-tree', BRANCH, '--', 'bin/kit.sh'], project.repo).split(' ')[0], '100755');
});

test('a kit of its own installer that declares UX rules asks for the go, is installed with it, and a second run finds its pull request', async () => {
  const uxRules = { skill: 'skills/screen-care/SKILL.md', parts: { code: 'skills/screen-care/code.md' } };
  const kit = commandKit({ files: new Map([[uxRules.skill, '# The rules\n'], [uxRules.parts.code, '# The rules for the code\n']]) });
  const { capabilities } = commandProfile(kit);
  const project = mergedWithEnv(commandSpec(kit, { capabilities: { ...capabilities, uxRules } }));
  const fake = commandSetup();
  const installs = () => shimCalls(fake.shimLog).filter(({ name }) => name === 'kit-install').length;

  const asked = await runSetup(project.repo, fake.env);

  assert.equal(asked.status, 1, asked.stdout);
  assert.equal(lines(asked.stderr).at(-1), noGo({ run: RUN, tag: 'v3', source: kit.url }));
  assert.equal(installs(), 0);

  const run = await runSetup(project.repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(installs(), 1);
  assert.equal(git(['ls-tree', BRANCH, '--', 'bin/kit.sh'], project.repo).split(' ')[0], '100755');

  const again = await runSetup(project.repo, fake.env, GO);

  assert.equal(again.status, 0, again.stderr);
  assert.equal(installs(), 1);
  assert.ok(lines(again.stdout).includes(`The kit's pull request is open: ${PULL}`), again.stdout);
});
