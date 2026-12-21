import { ENV_LOCAL, ENV_TEXT, OUTSIDE_LINE, RUN, commandKit, commandSetup, commandSpec, mergedWithEnv, shimCalls } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commonDir, git, removeTempFolders } from '../../support.mjs';
import { mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { statusOf } from '../kit-check/named-kit.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { BRANCH, LOCK, assertNothingWritten } from '../named-kit/support.mjs';
import { lines, runSetup, setupRecord } from '../support.mjs';

after(removeTempFolders);

const GO = ['--run-installer'];
const LOOP_OUTSIDE = 'uv tool install loop-tool==1.0.0';
const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';

test('TC-kit-installer-setup-03 the steps outside the project are printed before any install and never run: a kit of copied files, with no go', async () => {
  const kit = loopKit();
  const project = mergedTeam(specOn(kit, { install: { way: 'copy', files: ['loop.sh', 'tasks.md'], outside: [LOOP_OUTSIDE] } }));
  const fake = commandSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  const said = lines(run.stdout);
  const at = said.indexOf(OUTSIDE_LINE);
  assert.notEqual(at, -1, run.stdout);
  assert.equal(said[at + 1], `- ${LOOP_OUTSIDE}`);
  assert.ok(at < said.findIndex((line) => line.startsWith('Copied the kit at ')), run.stdout);
  assert.deepEqual(shimCalls(fake.shimLog), []);
});

test("the installer's files in a state folder stay out of git, and a tracked file it changed is committed and named in the pull request", async () => {
  const project = mergedWithEnv(commandSpec(commandKit(), { state: ['.kitstate/'] }));
  const fake = commandSetup({ KIT_INSTALL_EXTRA: JSON.stringify({ '.kitstate/run.json': '{}\n', 'README.md': '# csvtidy\n\nWith the kit.\n' }) });

  const run = await runSetup(project.repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(git(['diff', '--name-only', 'main', BRANCH], project.repo).split('\n').sort(), ['.claude/skills/kit/SKILL.md', 'README.md', LOCK, 'bin/kit.sh', 'tasks.md']);
  assert.equal(readFileSync(join(project.repo, '.kitstate', 'run.json'), 'utf8'), '{}\n');
  assert.equal(Object.hasOwn(JSON.parse(git(['show', `${BRANCH}:${LOCK}`], project.repo)).files, 'README.md'), false);
  const { body } = fake.model().pulls[0];
  assert.ok(body.includes('It also changed `README.md`') && body.includes(RUN), body);
});

const UNDONE = [
  ['an ignored file of the project it changed', { KIT_INSTALL_EXTRA: JSON.stringify({ [ENV_LOCAL]: 'TOKEN_NAME=from-the-kit\n' }) }, `the kit's installer ${RUN} changed ${ENV_LOCAL}, which the project ignores and had before it ran; the setup put back what the project had there and takes no such file${REMOVED}`],
  ['a commit of its own', { KIT_INSTALL_MODE: 'commit' }, `the kit's installer ${RUN} made a commit of its own, which the setup does not take${REMOVED}`],
  ['a lock of its own', { KIT_INSTALL_EXTRA: JSON.stringify({ [LOCK]: '{}\n' }) }, `the kit's installer ${RUN} wrote ${LOCK}, where the setup keeps the lock of the kit${REMOVED}`],
];

test('an installer that writes what the setup does not take is undone, the files of the project put back', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const { repo, main } = project;

  for (const [name, extra, line] of UNDONE) {
    const fake = commandSetup(extra);

    const run = await runSetup(repo, fake.env, GO);

    assert.equal(run.status, 1, `${name}: ${run.stdout}`);
    assert.equal(lines(run.stderr).at(-1), line, name);
    assert.deepEqual([git(['rev-parse', 'main'], repo), git(['branch', '--list', '--format=%(refname:short)'], repo)], [main, 'main'], name);
    assert.deepEqual([statusOf(repo), existsSync(join(repo, 'bin')), existsSync(join(repo, LOCK))], ['', false, false], name);
    assert.equal(readFileSync(join(repo, ENV_LOCAL), 'utf8'), ENV_TEXT, name);
    assert.equal(setupRecord(repo)?.kit, undefined, name);
    assert.deepEqual(fake.left(), [], name);
  }
});

const KEPT = 'creator-ignored-';
const keptCopies = (repo) => readdirSync(commonDir(repo)).filter((name) => name.startsWith(KEPT));

test('the copy of the ignored files lies in the git folder of the project while the installer runs, and one a stopped run left goes at the start of the next', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const stale = join(commonDir(project.repo), `${KEPT}stale`);
  mkdirSync(stale);
  writeFileSync(join(stale, ENV_LOCAL), ENV_TEXT);
  const fake = commandSetup({ KIT_INSTALL_SEE: commonDir(project.repo) });

  const run = await runSetup(project.repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  const [{ entries }] = shimCalls(fake.shimLog).filter(({ name }) => name === 'kit-install-saw');
  assert.equal(entries.filter((name) => name.startsWith(KEPT)).length, 1, entries.join(', '));
  assert.equal(entries.includes(`${KEPT}stale`), false, entries.join(', '));
  assert.deepEqual(keptCopies(project.repo), []);
  assert.deepEqual(fake.left(), []);
});

test('a copy a stopped run left whose files the project lacks or holds otherwise stops the next setup before anything, naming the folder and the paths, and stays', async () => {
  const project = mergedWithEnv(commandSpec(commandKit()));
  const stale = join(commonDir(project.repo), `${KEPT}stale`);
  mkdirSync(join(stale, 'config'), { recursive: true });
  writeFileSync(join(stale, ENV_LOCAL), 'TOKEN_NAME=the-only-copy\n');
  writeFileSync(join(stale, 'config', 'local.json'), '{}\n');
  const fake = commandSetup();

  const run = await runSetup(project.repo, fake.env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `A setup stopped before its end left its copy of files of the project that git ignores or this clone marks as unchanged, and the project lacks those files or holds them otherwise: ${ENV_LOCAL}, config/local.json in ${stale}. Nothing was changed: the owner puts back what is needed from there, removes the folder and runs the setup again.`);
  assert.deepEqual(shimCalls(fake.shimLog), []);
  assertNothingWritten(project, fake);
  assert.deepEqual([readFileSync(join(stale, ENV_LOCAL), 'utf8'), readFileSync(join(stale, 'config', 'local.json'), 'utf8')], ['TOKEN_NAME=the-only-copy\n', '{}\n']);
});
