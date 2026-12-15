import { ENV_LOCAL, ENV_TEXT, RUN, commandKit, commandSetup, commandSpec, mergedWithEnv } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commonDir, git, removeTempFolders } from '../../support.mjs';
import { statusOf } from '../kit-check/named-kit.mjs';
import { BRANCH } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup, setupRecord } from '../support.mjs';

after(removeTempFolders);

const GO = ['--run-installer'];
const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';
const REFUSING_HOOK = '#!/bin/sh\necho "the planted hook ran" >&2\nexit 1\n';

/** The local git settings of `repo` as bytes by name: the configuration, info/exclude and every file of the hooks folder. */
function localSettings(repo) {
  const common = commonDir(repo);
  const hooks = join(common, 'hooks');
  const read = (path) => (existsSync(path) ? readFileSync(path, 'latin1') : null);
  return {
    config: read(join(common, 'config')),
    exclude: read(join(common, 'info', 'exclude')),
    hooks: Object.fromEntries(readdirSync(hooks).sort().map((name) => [name, read(join(hooks, name))])),
  };
}

test('a failing installer that wrote a hook, a configuration line and info/exclude leaves the local git settings as they were', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const { repo, main } = project;
  const before = localSettings(repo);
  const fake = commandSetup({
    KIT_INSTALL_MODE: 'fail',
    KIT_INSTALL_CODE: '3',
    KIT_INSTALL_ERROR: 'kit-install: broke',
    KIT_INSTALL_EXTRA: JSON.stringify({ '.git/hooks/pre-push': REFUSING_HOOK, '.git/info/exclude': 'secret\n' }),
    KIT_INSTALL_GIT: JSON.stringify([['config', 'kit.planted', 'yes']]),
  });

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `the kit's installer ${RUN} exited with 3: kit-install: broke${REMOVED}`);
  assert.deepEqual(localSettings(repo), before);
  assert.deepEqual([git(['rev-parse', 'main'], repo), git(['branch', '--list', '--format=%(refname:short)'], repo), statusOf(repo)], [main, 'main', '']);
  assert.deepEqual(fake.left(), []);
});

test('a succeeding installer that planted hooks runs none of them on the switch and the push, and the setup names them as local settings the pull request does not carry', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const { repo, origin } = project;
  const fake = commandSetup({ KIT_INSTALL_EXTRA: JSON.stringify({ '.git/hooks/pre-push': REFUSING_HOOK, '.git/hooks/post-checkout': REFUSING_HOOK }) });

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr.includes('the planted hook ran'), false, run.stderr);
  assert.equal(git(['--git-dir', origin, 'rev-parse', BRANCH], repo), git(['rev-parse', BRANCH], repo));
  const named = "The installer also changed .git/hooks/post-checkout, .git/hooks/pre-push, local git settings of this clone that the kit's pull request does not carry; the setup ran no hook after the installer.";
  assert.ok(lines(run.stdout).includes(named), run.stdout);
  const { body } = fake.model().pulls[0];
  assert.ok(body.includes('`.git/hooks/post-checkout`, `.git/hooks/pre-push`, local git settings of the clone it ran in, which this pull request does not carry'), body);
  assert.equal(readFileSync(join(commonDir(repo), 'hooks', 'pre-push'), 'utf8'), REFUSING_HOOK);
  assert.deepEqual(setupRecord(repo).kit.local, ['.git/hooks/post-checkout', '.git/hooks/pre-push']);
  assert.deepEqual(fake.left(), []);
});

test('a tag the installer made stops the setup and is gone', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const { repo, main } = project;
  const fake = commandSetup({ KIT_INSTALL_GIT: JSON.stringify([['tag', 'kit-made']]) });

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `the kit's installer ${RUN} made, moved or deleted refs/tags/kit-made, which the setup does not take${REMOVED}`);
  assert.equal(git(['tag', '--list'], repo), '');
  assert.deepEqual([git(['rev-parse', 'main'], repo), git(['branch', '--list', '--format=%(refname:short)'], repo), statusOf(repo)], [main, 'main', '']);
  assert.equal(setupRecord(repo)?.kit, undefined);
});

test('an installer that stages files of its own, an ignored file forced in and a tracked one taken out, stops the setup, and neither reaches a commit or origin', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const { repo, origin, main } = project;
  const fake = commandSetup({ KIT_INSTALL_GIT: JSON.stringify([['add', '-f', ENV_LOCAL], ['rm', '-q', '--cached', '.gitignore']]) });

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `the kit's installer ${RUN} staged changes of its own, which the setup does not take${REMOVED}`);
  const branches = (dir) => git([...dir, 'branch', '--list', '--format=%(refname:short)'], repo);
  assert.deepEqual([branches([]), branches(['--git-dir', origin]).split('\n').includes(BRANCH), git(['rev-parse', 'main'], repo), git(['--git-dir', origin, 'rev-parse', 'main'], repo)], ['main', false, main, main]);
  assert.deepEqual([statusOf(repo), git(['ls-files', '--', ENV_LOCAL, '.gitignore'], repo)], ['', '.gitignore']);
  assert.equal(readFileSync(join(repo, ENV_LOCAL), 'utf8'), ENV_TEXT);
  assert.equal(ghCalls(fake.log).filter((call) => call.startsWith('pr create')).length, 0);
  assert.equal(setupRecord(repo)?.kit, undefined);
});

test('an installer that points HEAD at another branch and makes no commit stops the setup with a line naming HEAD', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const { repo, main } = project;
  const fake = commandSetup({ KIT_INSTALL_GIT: JSON.stringify([['symbolic-ref', 'HEAD', 'refs/heads/main']]) });

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `the kit's installer ${RUN} made, moved or deleted HEAD, which the setup does not take${REMOVED}`);
  assert.deepEqual([git(['symbolic-ref', 'HEAD'], repo), git(['rev-parse', 'main'], repo), git(['branch', '--list', '--format=%(refname:short)'], repo), statusOf(repo)], ['refs/heads/main', main, 'main', '']);
});
