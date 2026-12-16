import { TEXTS, TO, intoKit, intoSpec } from './support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, chmodSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { commonDir, git, removeTempFolders, tempFolder } from '../../support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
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

const SKILL = `${TO}SKILL.md`;

/** Makes a file symbolic link at `path` to `target`; answers false where the system refuses the right to make one. */
function fileLink(target, path) {
  mkdirSync(dirname(path), { recursive: true });
  try {
    symlinkSync(target, path, 'file');
    return true;
  } catch (error) {
    if (error.code === 'EPERM') return false;
    throw error;
  }
}

const NO_LINK = 'the system refuses to make a file symbolic link here (EPERM); the cloud suite on Linux runs it';
const fileLinkLine = (path) => `the project has a link at ${path}, where the kit copies a file, and nothing was written; the owner removes the link and runs the setup again`;

test('TC-copy-into-folder-08 a file link where the kit copies a file stops the setup before any read or write, and the place it leads to stays as it was', async (t) => {
  const project = mergedTeam(intoSpec(intoKit()));
  const { repo } = project;
  appendFileSync(join(commonDir(repo), 'info', 'exclude'), `/${SKILL}\n`);
  const outside = tempFolder('copied-into-outside-');
  const kitBytes = join(outside, 'SKILL.md');
  writeFileSync(kitBytes, TEXTS['skill/loop/SKILL.md']);
  chmodSync(kitBytes, 0o644);
  const mode = statSync(kitBytes).mode;

  for (const target of [join(outside, 'absent.md'), kitBytes]) {
    if (!fileLink(target, join(repo, SKILL))) return t.skip(NO_LINK);

    await assertStopsWith(project, fileLinkLine(SKILL));

    assert.deepEqual(readdirSync(outside), ['SKILL.md'], target);
    rmSync(join(repo, SKILL));
  }
  assert.deepEqual([readFileSync(kitBytes, 'utf8'), statSync(kitBytes).mode], [TEXTS['skill/loop/SKILL.md'], mode]);
});

const BIN = 'bin/loop.sh';

/** The loop spec on `kit`, copied at its own paths, with its loop at bin/loop.sh. */
const binSpec = (kit) => specOn(kit, {
  install: { way: 'copy', files: [BIN, 'tasks.md'] },
  capabilities: { start: { commands: [{ run: `./${BIN}`, held: BIN }] } },
  beyond: [{ name: 'stop word', sentence: 'The loop ends at the stop word.', run: `./${BIN} --stop`, held: BIN }],
});

/** The merged team on `spec`, with `path` listed in the project's own exclude rules. */
function mergedExcluding(spec, path) {
  const project = mergedTeam(spec);
  appendFileSync(join(commonDir(project.repo), 'info', 'exclude'), `/${path}\n`);
  return project;
}

test('TC-copy-into-folder-09 a junction on the way to a file of a kit copied at its own paths stops the setup before any write, and the folder it leads to stays as it was', async () => {
  const project = mergedExcluding(binSpec(loopKit({ paths: { loop: BIN } })), 'bin');
  const outside = tempFolder('copied-into-outside-');
  writeFileSync(join(outside, 'keep.txt'), KEEP);
  symlinkSync(outside, join(project.repo, 'bin'), 'junction');

  await assertStopsWith(project, `the project has a link at bin, on the way to ${BIN} where the kit copies a file, and nothing was written; the owner removes the link and runs the setup again`);

  assert.deepEqual(readdirSync(outside), ['keep.txt']);
  assert.equal(readFileSync(join(outside, 'keep.txt'), 'utf8'), KEEP);
});

test('TC-copy-into-folder-09 a file link where a kit copied at its own paths copies a file stops the setup before any write, and the path it leads to stays absent', async (t) => {
  const project = mergedExcluding(specOn(loopKit()), 'tasks.md');
  const outside = tempFolder('copied-into-outside-');
  if (!fileLink(join(outside, 'absent.md'), join(project.repo, 'tasks.md'))) return t.skip(NO_LINK);

  await assertStopsWith(project, fileLinkLine('tasks.md'));

  assert.deepEqual(readdirSync(outside), []);
});

test('TC-copy-into-folder-09 a file link at the lock of a kit copied into a folder stops the setup before any write, and the file it leads to stays as it was', async (t) => {
  const project = mergedExcluding(intoSpec(intoKit()), LOCK);
  const outsideFile = join(tempFolder('copied-into-outside-'), 'lock.json');
  writeFileSync(outsideFile, KEEP);
  if (!fileLink(outsideFile, join(project.repo, LOCK))) return t.skip(NO_LINK);

  await assertStopsWith(project, fileLinkLine(LOCK));

  assert.equal(readFileSync(outsideFile, 'utf8'), KEEP);
});
