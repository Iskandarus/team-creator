import { TO, intoKit, intoSpec } from './support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, mergedTeam } from '../../build/described-kit/support.mjs';
import { commonDir, git, removeTempFolders, tempFolder } from '../../support.mjs';
import { BRANCH, LOCK, assertNothingWritten, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const KEEP = 'the owner keeps this\n';

/** Runs the setup on `project` and holds it to stopping with `line` last on stderr, having written nothing. */
async function assertStopsWith(project, line) {
  const stopped = { ...project, main: git(['rev-parse', 'main'], project.repo) };
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), line);
  assertNothingWritten(stopped, fake);
}

const linkLine = (link) => `the project has a link at ${link}, on the way to ${TO} where the kit is copied, and nothing was written; the owner removes the link and runs the setup again`;

test('TC-copy-into-folder-06 a link on the way to the folder the kit is copied into stops the setup before any write, and the folder it leads to stays as it was', async () => {
  const project = mergedTeam(intoSpec(intoKit()));
  const { repo } = project;
  const outside = tempFolder('copied-into-outside-');
  writeFileSync(join(outside, 'keep.txt'), KEEP);
  appendFileSync(join(commonDir(repo), 'info', 'exclude'), '/.claude/skills\n');

  for (const link of ['.claude/skills/loop', '.claude/skills']) {
    mkdirSync(dirname(join(repo, link)), { recursive: true });
    symlinkSync(outside, join(repo, link), 'junction');

    await assertStopsWith(project, linkLine(link));

    assert.deepEqual(readdirSync(outside), ['keep.txt'], link);
    assert.equal(readFileSync(join(outside, 'keep.txt'), 'utf8'), KEEP);
    rmSync(join(repo, '.claude', 'skills'), { recursive: true, force: true });
  }
  assert.deepEqual(readdirSync(outside), ['keep.txt']);
});

test('TC-copy-into-folder-06 a file of the project with other bytes where a file of the kit is copied stops the setup before any write, and equal bytes pass', async () => {
  const kit = intoKit();
  const project = mergedTeam(intoSpec(kit));
  commitFiles(project.repo, { [`${TO}tasks.md`]: "- [ ] the owner's own\n" }, 'Add the task list');

  await assertStopsWith(project, `the project already has ${TO}tasks.md with other bytes than the kit at ${kit.commit} of ${kit.url}, and nothing was written; the owner moves them aside on main and runs the setup again`);

  commitFiles(project.repo, { [`${TO}tasks.md`]: '- [ ] one\n' }, 'Take the task list of the kit');
  const passed = await runSetup(project.repo, namedSetup().env);
  assert.equal(passed.status, 0, passed.stderr);
  assert.ok(git(['diff', '--name-only', 'main', BRANCH], project.repo).split('\n').includes(LOCK));
});

test('TC-copy-into-folder-06 two files of the kit that land on one file where case is ignored stop the setup before any write', async () => {
  const kit = intoKit({ 'skill/loop/Notes.md': 'upper\n', 'skill/loop/notes.md': 'lower\n' });
  const project = mergedTeam(intoSpec(kit));

  await assertStopsWith(project, `the kit at ${kit.commit} of ${kit.url} cannot be copied, and nothing was written: skill/loop/Notes.md and skill/loop/notes.md land on one file of the project on a file system that ignores case`);
});
