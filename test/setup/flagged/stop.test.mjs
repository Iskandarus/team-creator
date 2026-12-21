import { git, removeTempFolders } from '../../support.mjs';
import { BUG, CHECK, CONFIG, HOOK, LINE, LOOP, RECORD, TASKS, branchesOf, copiedProject, flag, flaggedState, foldered, holding } from './support.mjs';
import assert from 'node:assert/strict';
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { configKit } from '../../build/config-file/support.mjs';
import { mergedTeam } from '../../build/described-kit/support.mjs';
import { commandKit, commandProfile, commandSetup, commandSpec, mergedWithEnv, shimCalls } from '../command-kit/support.mjs';
import { COPIED, FROM, TEXTS, TO, intoKit, intoSpec } from '../copied-into/support.mjs';
import { KIT_FILE, boardSpec } from '../kit-board/support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { mergedOn } from '../copied-kit/support.mjs';
import { fakeKit } from '../kit-check/support.mjs';
import { listedTasks } from '../kit-task-list/support.mjs';
import { assertNothingWritten, droppingBranch, flaggingAfterGh, forkSpec, namedSetup } from '../named-kit/support.mjs';
import { lines, linesAbove, mergedProject, runSetup, setupRecord, specOf } from '../support.mjs';

after(removeTempFolders);

const ASSUME = '--assume-unchanged';
const SKIP = '--skip-worktree';
const KIT_TEXTS = Object.fromEntries(COPIED.map((path) => [path, TEXTS[path.replace(TO, FROM)]]));

let fork;
const forkedProject = () => mergedProject(forkSpec(fork ??= forkKit()));

/** Runs the setup of `project` with the stand-in `fake` and holds it to stopping before any write at its flagged `paths`, which the line names as `named`. */
async function assertStopped(project, paths, { fake = namedSetup(), args = [], named = paths[0] } = {}) {
  const before = flaggedState(project.repo, paths);

  const run = await runSetup(project.repo, fake.env, args);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), LINE(named), run.stderr);
  assertNothingWritten(project, fake);
  assert.deepEqual(flaggedState(project.repo, paths), before);
  return run;
}

/** The project of the kit its own installer installs, whose profile names the entry line of its task file, with that file on main. */
function entryProject() {
  const kit = commandKit();
  const { capabilities } = commandProfile(kit);
  return holding(mergedWithEnv(commandSpec(kit, { capabilities: { ...capabilities, tasks: listedTasks() } })), { 'tasks.md': '- [ ] ours\n' });
}

const BLANK_LINES = (text) => `${text}\n\n`;

const WRITTEN = [
  ['(a) a file of a manifest kit', HOOK, ASSUME, () => holding(forkedProject(), { [HOOK]: 'theirs\n' }), () => 'mine\n'],
  ['(b) the configuration with the board number', CONFIG, SKIP, forkedProject, BLANK_LINES],
  ["(c) the creator's record", RECORD, ASSUME, forkedProject, (text) => `${text}\n`],
  ['(d) a seed deleted from the disk', BUG, SKIP, forkedProject, null],
  ['(e) a file a copied kit makes running', LOOP, ASSUME, copiedProject],
  ["(f) a copied kit's own configuration that keeps the board number", KIT_FILE, ASSUME, () => mergedTeam(boardSpec(configKit())), (text) => `${text}# mine\n`],
];

for (const [name, path, mark, prepared, text] of WRITTEN) {
  test(`TC-flagged-kit-paths-02 a setup stops before any write at a flagged file it is about to write: ${name}`, async () => {
    const project = prepared();
    flag(project.repo, path, mark, text ?? undefined);
    if (text === null) rmSync(join(project.repo, path));

    await assertStopped(project, [path]);
  });
}

test("TC-flagged-kit-paths-02 a setup stops before any write at a flagged file it is about to write: (g) the task file of a kit its own installer installs, which is never started", async () => {
  const project = entryProject();
  flag(project.repo, 'tasks.md', ASSUME, (text) => `${text}- [ ] mine\n`);
  const fake = commandSetup();

  await assertStopped(project, ['tasks.md'], { fake, args: ['--run-installer'] });

  assert.deepEqual(shimCalls(fake.shimLog), []);
});

const STATES = [
  ["(a) the kit's bytes on main and on disk", TEXTS[`${FROM}check.sh`], (text) => text],
  ["(b) the kit's bytes on disk over an older text of main", '#!/bin/sh\n# an older check\n', () => TEXTS[`${FROM}check.sh`]],
  ["(c) the kit's bytes on main, deleted from the disk", TEXTS[`${FROM}check.sh`], null],
];

for (const [name, committed, text] of STATES) {
  test(`TC-flagged-kit-paths-03 a copied kit stops at its flagged file in every state of it: ${name}`, async () => {
    const project = copiedProject({ [CHECK]: committed });
    flag(project.repo, CHECK, ASSUME, text ?? undefined);
    if (text === null) rmSync(join(project.repo, CHECK));

    await assertStopped(project, [CHECK]);
  });
}

test('TC-flagged-kit-paths-03 a copied kit stops at its flagged file in every state of it: (d) all four files of the copy', async () => {
  const project = copiedProject(KIT_TEXTS);
  for (const path of COPIED) flag(project.repo, path, ASSUME);

  const run = await assertStopped(project, COPIED, { named: `4 files (${TO}SKILL.md, ${CHECK}, ${LOOP} and 1 more)` });

  assert.deepEqual(linesAbove(run.stderr, 4), [`${TO}SKILL.md`, CHECK, LOOP, TASKS]);
});

test('a copied kit stops at a flagged file deleted from the disk where it needs a folder, which git would drop from the index', async () => {
  const project = holding(mergedTeam(intoSpec(intoKit())), { '.claude/skills/loop': 'ours\n' });
  flag(project.repo, '.claude/skills/loop', SKIP);
  rmSync(join(project.repo, '.claude', 'skills', 'loop'));

  await assertStopped(project, ['.claude/skills/loop']);
});

const REPLACED = [
  ['(a) a file where a copied kit has its folder', '.claude/skills/loop', ASSUME, () => mergedTeam(intoSpec(intoKit()))],
  ['(b) a file where a manifest kit has its hooks', '.githooks', ASSUME, forkedProject],
  ['(c) a link over the folder of a copied kit', '.claude/skills', SKIP, () => mergedTeam(intoSpec(intoKit())), { link: true }],
];

for (const [name, path, mark, prepared, as] of REPLACED) {
  test(`TC-flagged-kit-paths-05 a setup stops before any write at a flagged path the owner replaced by a folder the kit writes under, and leaves the owner's ignored file there: ${name}`, async () => {
    const project = foldered(prepared(), path, mark, as);
    assert.equal(git(['status', '--porcelain'], project.repo), '');

    await assertStopped(project, [project.mine], { named: path });

    assert.deepEqual(readdirSync(join(project.repo, path)), ['mine.private']);
  });
}

const IN_THE_PROJECT = 'nothing was written in the project';

/** Runs the setup of `repo` in `env` and holds it to stopping in the project as `before` at the flagged hook, with the owner's bytes. */
async function assertStoppedLater(repo, env, before) {
  const run = await runSetup(repo, env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), LINE(HOOK, IN_THE_PROJECT), run.stderr);
  assert.deepEqual(branchesOf(repo), before);
  assert.deepEqual(flaggedState(repo, [HOOK]).files[0][1], 'mine\n');
  assert.equal(git(['ls-files', '-v', '--', HOOK], repo), `h ${HOOK}`);
}

test('a file of the kit the owner flags while the setup makes the board stops it before its branch, and a second run goes on with that board', async () => {
  const { repo } = holding(forkedProject(), { [HOOK]: 'theirs\n' });
  const fake = namedSetup();

  await assertStoppedLater(repo, flaggingAfterGh(fake.env, HOOK, 'mine\n'), branchesOf(repo));

  const { board, kit } = setupRecord(repo);
  assert.deepEqual([typeof board.number, kit], ['number', undefined]);
  assert.deepEqual(fake.left(), []);
});

test('the default kit whose branch goes during a second run stops at its flagged file before it is installed again', async () => {
  const kit = fakeKit('v10');
  const { repo, origin, main } = holding(mergedOn(specOf('go-cli'), kit.url), { [HOOK]: 'theirs\n' });
  const fake = namedSetup({ standIn: kit.url });
  git(['remote', 'remove', 'origin'], repo);
  assert.equal((await runSetup(repo, fake.env)).status, 0);
  git(['remote', 'add', 'origin', origin], repo);
  flag(repo, HOOK, ASSUME, () => 'mine\n');

  await assertStoppedLater(repo, droppingBranch(fake.env), `main ${main}`);

  assert.deepEqual(fake.left(), []);
});
