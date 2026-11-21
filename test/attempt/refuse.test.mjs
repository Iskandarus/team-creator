import { git, removeTempFolders } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { attempt } from '../../live/attempt.mjs';
import { copyState } from '../../live/runs/copy.mjs';
import { creatorOf, fakeHome, liveRoot, noProbe, owner, runCli, sourceRepo, tableOf } from './support.mjs';

after(removeTempFolders);

const RUN_NAMES = 'agent-office-empty, secretgram-description, pdm-no-team, pdm-own-claude, tgrm-rebuild-client';

const homeEnvironment = (home) => ({ ...process.env, HOME: home, USERPROFILE: home });

function refusedWith(result, line) {
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, `${line}\n`);
}

test('TC-creator-scored-runs-02 an unknown run is refused naming the five runs, and nothing is made under the root', () => {
  const root = liveRoot();

  refusedWith(runCli(['--run', 'pdm', '--root', root]), `unknown run pdm; the runs are ${RUN_NAMES}`);
  assert.equal(existsSync(root), false);
});

test('TC-creator-scored-runs-02 a root inside the home folder is refused, and nothing is made under it', () => {
  const home = fakeHome();
  const root = join(home, 'creator-runs');
  const source = sourceRepo('secretgram', { 'docs/SPEC.md': '# Spec\n' });

  refusedWith(runCli(['--run', 'secretgram-description', '--root', root, '--source', source], homeEnvironment(home)), `the run must live outside the home folder: ${root}`);
  assert.equal(existsSync(root), false);
});

test('TC-creator-scored-runs-02 a source without the run commit is refused naming the commit, and nothing is made under the root', () => {
  const root = liveRoot();
  const source = sourceRepo('secretgram', { 'docs/SPEC.md': '# Spec\n', 'docs/ORDER.md': '# Order\n' });

  refusedWith(runCli(['--run', 'secretgram-description', '--root', root, '--source', source], homeEnvironment(fakeHome())), `the source ${source} has no commit b20808a`);
  assert.equal(existsSync(root), false);
});

test('TC-creator-scored-runs-02 an attempt whose propose refuses keeps its spec and transcript, names the cause, resets the copy and counts as failed', () => {
  const source = sourceRepo('fixture', { 'README.md': '# Fixture\n', '.gitignore': '.claude/*\n!.claude/skills/\n' });
  const home = fakeHome();
  const root = liveRoot();
  const table = tableOf('fixture', source);
  const run = () => attempt({ run: 'fixture', root, source, home, table, creator: creatorOf({ home }), owner, probe: noProbe });

  const first = run();

  const out = join(root, 'fixture', 'attempt-1');
  for (const file of ['spec.json', 'transcript.md', 'checklist-error.txt']) assert.ok(existsSync(join(out, file)), `attempt-1 lacks ${file}`);
  for (const file of ['checklist.json', 'checklist.md', 'team']) assert.equal(existsSync(join(out, file)), false, `attempt-1 holds ${file}`);
  const cause = readFileSync(join(out, 'checklist-error.txt'), 'utf8');
  assert.match(cause, /\.claude\/agents\/[\w-]+\.md \(git ignores it\)/);
  assert.equal(first.failed, true);
  assert.equal(first.pass, false);
  assert.deepEqual(copyState(first.repo), { status: '', branches: 'main', main: first.initial.main, autopilot: false });
  assert.equal(git(['rev-list', '--count', 'main'], first.repo), '1');

  const second = run();

  assert.equal(second.attempt, 2);
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'fixture', 'attempts.json'), 'utf8')).map(({ attempt: number, failed, score }) => [number, failed, score]), [[1, true, null], [2, true, null]]);
  assert.equal(JSON.parse(readFileSync(join(root, 'fixture', 'attempts.json'), 'utf8'))[0].cause, cause.trim());
});
