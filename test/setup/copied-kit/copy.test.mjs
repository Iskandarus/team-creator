import { TITLES, bytesAt, heldState, sha256 } from './support.mjs';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { after, test } from 'node:test';
import { commitFiles, mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { statusOf } from '../kit-check/named-kit.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { BRANCH, LOCK, assertNothingWritten, namedSetup } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const TASK_LINE = 'The kit keeps its tasks in tasks.md: the owner adds these first tasks there, in this order:';
const NUMBERED = TITLES.map((title, index) => `${index + 1}. ${title}`);

/** The loop kit set up once on its merged project: the kit, the project, the stand-in gh and the first run. */
async function setUpLoop() {
  const kit = loopKit();
  const project = mergedTeam(specOn(kit));
  const fake = namedSetup();
  const run = await runSetup(project.repo, fake.env);
  return { kit, project, fake, run };
}

test('TC-copied-kit-setup-02 a kit of copied files is installed from its pinned commit with its lock, and the first tasks are printed for its own list', async () => {
  const { kit, project, fake, run } = await setUpLoop();
  const { repo, origin, main } = project;

  assert.equal(run.status, 0, run.stderr);
  assert.equal(git(['rev-list', '--count', `main..${BRANCH}`], repo), '1');
  assert.deepEqual(git(['diff', '--name-only', 'main', BRANCH], repo).split('\n').sort(), [LOCK, 'loop.sh', 'tasks.md']);
  const loop = bytesAt(kit.bare, kit.commit, 'loop.sh');
  const tasks = bytesAt(kit.bare, kit.commit, 'tasks.md');
  assert.deepEqual(bytesAt(repo, BRANCH, 'loop.sh'), loop);
  assert.equal(String(tasks), '- [ ] one\n');
  assert.deepEqual(bytesAt(repo, BRANCH, 'tasks.md'), tasks);
  const lock = { source: kit.url, tag: null, commit: kit.commit, files: { 'loop.sh': sha256(loop), 'tasks.md': sha256(tasks) } };
  assert.equal(String(bytesAt(repo, BRANCH, LOCK)), `${JSON.stringify(lock, null, 2)}\n`);
  const said = lines(run.stdout);
  assert.ok(said.includes('The kit has no board: the setup makes none.'), run.stdout);
  assert.ok(said.includes('The kit has no roadmap: the setup adds no roadmap row.'), run.stdout);
  const at = said.indexOf(TASK_LINE);
  assert.notEqual(at, -1, run.stdout);
  assert.deepEqual(said.slice(at + 1, at + 4), NUMBERED);
  const calls = ghCalls(fake.log);
  assert.equal(calls.length, 1, calls.join('\n'));
  assert.match(calls[0], /^pr create --base main --head creator\/setup-kit /);
  const { body } = fake.model().pulls[0];
  assert.ok(body.includes(kit.url) && body.includes(kit.commit), body);
  assert.equal(body.includes('kit.mjs update'), false, body);
  assert.equal(body.includes('autopilot.config.json'), false, body);
  assert.deepEqual([git(['rev-parse', 'main'], repo), git(['--git-dir', origin, 'rev-parse', 'main'], repo)], [main, main]);
});

/** Runs the setup again on `project` with the stand-in `fake` and holds it to changing nothing; answers what it printed. */
async function assertSecondRunChangesNothing(project, fake) {
  const before = heldState(project);
  const calls = ghCalls(fake.log).length;

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(heldState(project), before);
  assert.equal(statusOf(project.repo), '');
  const later = ghCalls(fake.log).slice(calls);
  assert.deepEqual(later.filter((call) => call.startsWith('pr create') || call.startsWith('issue create') || call.startsWith('project')), [], later.join('\n'));
  assert.deepEqual(fake.left(), []);
  return lines(run.stdout);
}

test('TC-copied-kit-setup-03 a second run of the setup on a kit of copied files fetches nothing and changes nothing, before and after the merge', async () => {
  const { kit, project, fake, run } = await setUpLoop();
  assert.equal(run.status, 0, run.stderr);
  rmSync(kit.bare, { recursive: true, force: true });

  const open = await assertSecondRunChangesNothing(project, fake);
  assert.ok(open.includes("The kit's pull request is open: https://github.com/example/csvtidy/pull/1"), open.join('\n'));

  git(['merge', '-q', '--ff-only', BRANCH], project.repo);
  git(['push', '-q', 'origin', 'main'], project.repo);
  const merged = await assertSecondRunChangesNothing(project, fake);
  assert.ok(merged.includes('The kit is on main already: autopilot-kit.lock.json is committed there.'), merged.join('\n'));
});

test('a file to copy that the project already has with other bytes stops the setup before any write, and equal bytes pass', async () => {
  const kit = loopKit();
  const project = mergedTeam(specOn(kit));
  commitFiles(project.repo, { 'tasks.md': '- [ ] the owner\'s own\n' }, 'Add the task list');
  const stopped = { ...project, main: git(['rev-parse', 'main'], project.repo) };
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `the project already has tasks.md with other bytes than the kit at ${kit.commit} of ${kit.url}, and nothing was written; the owner moves them aside on main and runs the setup again`);
  assertNothingWritten(stopped, fake);

  commitFiles(project.repo, { 'tasks.md': '- [ ] one\n' }, 'Take the task list of the kit');
  const passed = await runSetup(project.repo, namedSetup().env);
  assert.equal(passed.status, 0, passed.stderr);
  assert.deepEqual(git(['diff', '--name-only', 'main', BRANCH], project.repo).split('\n').sort(), [LOCK, 'loop.sh']);
});
