import { TEMP, ghCalls, git, lines, mergedProject, releaseSource, runNode, runSetup, setupEnvironment, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';
import { readTag } from '../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { removeTempFolders } from '../support.mjs';
import { ownBoard } from './board/support.mjs';

after(removeTempFolders);

const SEEDS = ['.github/ISSUE_TEMPLATE/bug.md', '.github/ISSUE_TEMPLATE/config.yml', '.github/ISSUE_TEMPLATE/task.md', '.github/pull_request_template.md', 'docs/workflow/test-cases.md', '.mcp.json'];
const LOCK = 'autopilot-kit.lock.json';
const TEAM_RECORD = '.claude/autopilot-team.lock.json';
const BRANCH = 'creator/setup-kit';
const LOADS = "const { loadConfig } = await import(process.argv[1]); loadConfig(process.cwd()); console.log('loaded');";

let source;
let fetched;

before(() => {
  source = releaseSource('v2');
  const folder = mkdtempSync(join(TEMP, 'kit-tag-'));
  try {
    fetched = readTag(source.url, 'v2', folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

const show = (repo, ref, path) => git(['show', `${ref}:${path}`], repo);

function loadsAndIsCurrent(repo) {
  const loaded = runNode(['--input-type=module', '-e', LOADS, pathToFileURL(join(repo, 'scripts/autopilot/config/load.mjs')).href], repo);
  assert.equal(loaded.status, 0, loaded.stderr);
  assert.equal(loaded.stdout.trim(), 'loaded');
  assert.equal(runNode([join(repo, 'scripts/autopilot/resources/machine/place.mjs')], repo).status, 0);
  const update = runNode([join(repo, 'scripts/autopilot/kit/kit.mjs'), 'update', '--ref', 'v2'], repo);
  assert.equal(update.status, 0, update.stderr);
  assert.equal(update.stdout.trim(), 'already at v2');
}

test('TC-creator-setup-01 installs the kit at v2 with its lock on creator/setup-kit, opens one pull request and leaves main as it was', async () => {
  const { repo, origin, main } = mergedProject(specOf('go-cli'));
  const seedsOnMain = Object.fromEntries(SEEDS.map((path) => [path, show(repo, 'main', path)]));
  const { env, log } = setupEnvironment({}, { CSVTIDY_AUTOPILOT_URL: '', CSVTIDY_AUTOPILOT_TOKEN: '' });

  const result = await runSetup(repo, env, ['--from', source.url]);

  assert.equal(result.status, 0, result.stderr);
  const installed = lines(result.stdout).find((line) => line.startsWith('installed '));
  assert.equal(installed, `installed v2: ${fetched.kit.size} kit files written, 0 seeds written, 6 kept as the project's`);
  for (const path of SEEDS) assert.equal(show(repo, BRANCH, path), seedsOnMain[path], `${path} changed`);

  const lock = JSON.parse(show(repo, BRANCH, LOCK));
  assert.deepEqual(lock, { source: source.url, tag: 'v2', commit: git(['rev-parse', 'v2^{commit}'], source.bare), files: Object.fromEntries([...fetched.kit].map(([path, entry]) => [path, entry.hash]).sort(([a], [b]) => (a < b ? -1 : 1))) });
  assert.equal(JSON.parse(show(repo, BRANCH, 'autopilot.config.json')).project.number, 7);
  assert.equal(JSON.parse(show(repo, 'main', 'autopilot.config.json')).project.number, undefined);
  const changed = git(['diff', '--name-only', 'main', BRANCH], repo).split('\n').sort();
  assert.deepEqual(changed, ['autopilot.config.json', TEAM_RECORD, LOCK, ...fetched.kit.keys()].sort());

  assert.equal(git(['rev-parse', 'main'], repo), main);
  assert.equal(git(['--git-dir', origin, 'rev-parse', 'main'], repo), main);
  assert.equal(git(['--git-dir', origin, 'rev-parse', BRANCH], repo), git(['rev-parse', BRANCH], repo));
  assert.equal(git(['branch', '--show-current'], repo), 'main');
  assert.equal(git(['status', '--porcelain'], repo), '');
  const created = ghCalls(log).filter((call) => call.startsWith('pr create'));
  assert.equal(created.length, 1, ghCalls(log).join('\n'));
  assert.match(created[0], /^pr create --base main --head creator\/setup-kit /);

  git(['switch', '-q', BRANCH], repo);
  loadsAndIsCurrent(repo);
});

test('TC-creator-setup-board-set-01 a configuration that already names the board gets no board commit, and the kit still reaches its pull request', async () => {
  const spec = specOf('go-cli');
  spec.project.board.number = 7;
  const { repo, main } = mergedProject(spec);
  const { env, log } = setupEnvironment({ projects: { 7: ownBoard({ number: 7 }) } }, { CSVTIDY_AUTOPILOT_URL: '', CSVTIDY_AUTOPILOT_TOKEN: '' });

  const result = await runSetup(repo, env, ['--from', source.url]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(show(repo, BRANCH, 'autopilot.config.json')).project.number, 7);
  assert.deepEqual(git(['log', '--format=%s', `main..${BRANCH}`], repo).split('\n'), ['Install the autopilot kit at v2 with its lock']);
  assert.deepEqual(git(['diff', '--name-only', 'main', BRANCH], repo).split('\n').sort(), [LOCK, ...fetched.kit.keys()].sort());
  assert.equal(ghCalls(log).filter((call) => call.startsWith('pr create')).length, 1);
  assert.equal(git(['rev-parse', 'main'], repo), main);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test("TC-creator-setup-named-board-04 the kit's pull request says whether the board was the project's already or the setup created it", async () => {
  const named = specOf('go-cli');
  named.project.board.number = 7;
  const kept = setupEnvironment({ projects: { 7: ownBoard({ number: 7 }) } }, { CSVTIDY_AUTOPILOT_URL: '', CSVTIDY_AUTOPILOT_TOKEN: '' });
  assert.equal((await runSetup(mergedProject(named).repo, kept.env, ['--from', source.url])).status, 0);
  const keptBody = kept.model().pulls[0].body;
  assert.match(keptBody, /points them at the project's own board, which the team's configuration names/);
  assert.doesNotMatch(keptBody, /the setup created/);

  const created = setupEnvironment({}, { CSVTIDY_AUTOPILOT_URL: '', CSVTIDY_AUTOPILOT_TOKEN: '' });
  const { repo } = mergedProject(specOf('go-cli'));
  assert.equal((await runSetup(repo, created.env, ['--from', source.url])).status, 0);
  assert.match(created.model().pulls[0].body, /points them at the board the setup created and linked to this repository/);
  assert.match(git(['log', '-1', '--format=%B', `${BRANCH}~1`], repo), /The setup created the GitHub Project of the team/);
});

test('TC-creator-setup-01 the installed kit still loads and is current after the branch is checked out again with core.autocrlf=true', async () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const { env } = setupEnvironment({}, { CSVTIDY_AUTOPILOT_URL: '', CSVTIDY_AUTOPILOT_TOKEN: '' });
  assert.equal((await runSetup(repo, env, ['--from', source.url])).status, 0);
  git(['switch', '-q', BRANCH], repo);
  git(['config', 'core.autocrlf', 'true'], repo);

  for (const path of git(['ls-files'], repo).split('\n')) unlinkSync(join(repo, path));
  git(['checkout', '--', '.'], repo);

  assert.ok(readFileSync(join(repo, 'scripts/autopilot/shell.mjs'), 'utf8').includes('\r\n'));
  loadsAndIsCurrent(repo);
});
