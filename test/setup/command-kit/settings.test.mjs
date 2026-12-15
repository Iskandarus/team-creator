import { RUN, commandKit, commandSetup, commandSpec, mergedWithEnv } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commonDir, git, removeTempFolders } from '../../support.mjs';
import { statusOf } from '../kit-check/named-kit.mjs';
import { BRANCH } from '../named-kit/support.mjs';
import { lines, runSetup, setupRecord } from '../support.mjs';

after(removeTempFolders);

const GO = ['--run-installer'];
const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';
const REFUSING_HOOK = '#!/bin/sh\necho "the planted hook ran" >&2\nexit 1\n';
const INCLUDED = 'team.gitconfig';
const INCLUDED_TEXT = '[team]\n\tname = before\n';

const barred = (names) => `the kit's installer ${RUN} changed local git settings the setup does not take: ${names}; the owner makes such a setting by hand${REMOVED}`;

/** The files of `repo` that hold its local git settings, as text by name, null for one that is not there. */
function settingFiles(repo) {
  const common = commonDir(repo);
  const read = (path) => (existsSync(path) ? readFileSync(path, 'latin1') : null);
  return Object.fromEntries(['config', INCLUDED, 'info/attributes', 'hooks/pre-push'].map((name) => [name, read(join(common, name))]));
}

const CHANGED = [
  ['a filter driver', { KIT_INSTALL_GIT: JSON.stringify([['config', 'filter.kit.clean', 'kit-clean'], ['config', 'filter.kit.smudge', 'kit-smudge']]) }, 'filter.kit.clean, filter.kit.smudge'],
  ['an ssh command', { KIT_INSTALL_GIT: JSON.stringify([['config', 'core.sshCommand', 'ssh -i kit-key']]) }, 'core.sshcommand'],
  ['a line of info/attributes', { KIT_INSTALL_EXTRA: JSON.stringify({ '.git/info/attributes': '* filter=kit\n' }) }, '.git/info/attributes'],
  ['a file the configuration includes', { KIT_INSTALL_EXTRA: JSON.stringify({ [`.git/${INCLUDED}`]: '[team]\n\tname = kit\n' }) }, 'team.name'],
  ['an include of its own', { KIT_INSTALL_GIT: JSON.stringify([['config', '--add', 'include.path', 'kit.gitconfig']]), KIT_INSTALL_EXTRA: JSON.stringify({ '.git/kit.gitconfig': '[credential]\n\thelper = kit\n' }) }, 'credential.helper, include.path'],
];

test('a succeeding installer that changes the local git configuration, a file it includes or info/attributes stops the setup, and the settings are as they were', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const { repo, main } = project;
  writeFileSync(join(commonDir(repo), INCLUDED), INCLUDED_TEXT);
  git(['config', 'include.path', INCLUDED], repo);
  const before = settingFiles(repo);

  for (const [name, extra, names] of CHANGED) {
    const fake = commandSetup(extra);

    const run = await runSetup(repo, fake.env, GO);

    assert.equal(run.status, 1, `${name}: ${run.stdout}`);
    assert.equal(lines(run.stderr).at(-1), barred(names), name);
    assert.deepEqual(settingFiles(repo), before, name);
    assert.deepEqual([git(['rev-parse', 'main'], repo), git(['branch', '--list', '--format=%(refname:short)'], repo), statusOf(repo)], [main, 'main', ''], name);
    assert.equal(setupRecord(repo)?.kit, undefined, name);
    assert.deepEqual(fake.left(), [], name);
  }
});

test('an installer that sets core.hooksPath alone passes, runs no hook of it, and the setup names that setting', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const { repo, origin } = project;
  const fake = commandSetup({ KIT_INSTALL_GIT: JSON.stringify([['config', 'core.hooksPath', '.git/kit/hooks']]), KIT_INSTALL_EXTRA: JSON.stringify({ '.git/kit/hooks/pre-push': REFUSING_HOOK }) });

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr.includes('the planted hook ran'), false, run.stderr);
  assert.equal(git(['--git-dir', origin, 'rev-parse', BRANCH], repo), git(['rev-parse', BRANCH], repo));
  assert.ok(lines(run.stdout).includes("The installer also changed core.hooksPath, local git settings of this clone that the kit's pull request does not carry; the setup ran no hook after the installer."), run.stdout);
  assert.deepEqual(setupRecord(repo).kit.local, ['core.hooksPath']);
  assert.equal(git(['config', '--get', 'core.hooksPath'], repo), '.git/kit/hooks');
});

test("with core.hooksPath in the project's own files, a hook a failing installer wrote in the git folder's own hooks folder is undone", async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const { repo } = project;
  git(['config', 'core.hooksPath', '.githooks'], repo);
  const before = settingFiles(repo);
  const fake = commandSetup({ KIT_INSTALL_MODE: 'fail', KIT_INSTALL_CODE: '3', KIT_INSTALL_ERROR: 'kit-install: broke', KIT_INSTALL_EXTRA: JSON.stringify({ '.git/hooks/pre-push': REFUSING_HOOK }) });

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `the kit's installer ${RUN} exited with 3: kit-install: broke${REMOVED}`);
  assert.deepEqual(settingFiles(repo), before);
});
