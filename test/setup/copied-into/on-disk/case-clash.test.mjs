import { commonDir, git, removeTempFolders, tempFolder } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, mergedTeam, specOn } from '../../../build/described-kit/support.mjs';
import { bytesAt } from '../../copied-kit/support.mjs';
import { loopKit } from '../../kit-profile/support.mjs';
import { BRANCH, LOCK, assertNothingWritten, namedSetup } from '../../named-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';
import { TEXTS, TO, intoKit, intoSpec, treeKit } from '../support.mjs';

after(removeTempFolders);

const OWNERS = "- [ ] the owner's own\n";
const A_FILE = 'a file\n';
const OWN_SCRIPT = "#!/bin/sh\n# the owner's own\n";
const LOOP_TEXT = TEXTS['skill/loop/loop.sh'];
const KIT_TASKS = TEXTS['skill/loop/tasks.md'];
const BIN_LOOP = 'bin/loop.sh';

const REST = 'one path on a file system that ignores case, and nothing was written; the owner moves it aside on main and runs the setup again';
const fileLine = (found, path) => `the project has ${found} where the kit copies ${path}, ${REST}`;
const folderLine = (found, folder, path) => `the project has ${found} where the kit needs a folder ${folder} for ${path}, ${REST}`;

/** The loop spec on `kit`, copied at its own paths, with its loop at `loop`. */
const loopAt = (kit, loop) => specOn(kit, {
  install: { way: 'copy', files: [loop, 'tasks.md'] },
  capabilities: { start: { commands: [{ run: `./${loop}`, held: loop }] } },
  beyond: [{ name: 'stop word', sentence: 'The loop ends at the stop word.', run: `./${loop} --stop`, held: loop }],
});

const loopSpecAt = (loop) => loopAt(loopKit({ paths: { loop } }), loop);

/** Whether the file system of the temp folder takes `Probe` and `probe` for one name. */
function ignoresCase() {
  const folder = tempFolder('copied-into-case-');
  writeFileSync(join(folder, 'Probe'), A_FILE);
  return existsSync(join(folder, 'probe'));
}

/** Lists `path` in the project's own exclude rules. */
const exclude = (repo, path) => appendFileSync(join(commonDir(repo), 'info', 'exclude'), `/${path}\n`);

/** Runs the setup on `project` and holds it to stopping with `line` last on stderr and no line of another stop, having written nothing. */
async function assertStopsWith(project, line) {
  const stopped = { ...project, main: git(['rev-parse', 'main'], project.repo) };
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), line);
  assert.doesNotMatch(run.stderr, /with other bytes|the project has a file at|EEXIST|ENOTDIR/);
  assertNothingWritten(stopped, fake);
  assert.equal(git(['status', '--porcelain'], project.repo), '');
}

const SAME_NAME = [
  { name: '(a) a tracked Tasks.md with other bytes', spec: () => specOn(loopKit()), found: 'Tasks.md', path: 'tasks.md', text: OWNERS },
  { name: "(b) a tracked TASKS.MD with the kit's bytes", spec: () => specOn(loopKit()), found: 'TASKS.MD', path: 'tasks.md', text: KIT_TASKS },
  { name: '(c) an ignored, untracked Tasks.md under the folder of the kit', spec: () => intoSpec(intoKit()), found: `${TO}Tasks.md`, path: `${TO}tasks.md`, text: KIT_TASKS, untracked: true },
  { name: "(d) a tracked Autopilot-Kit.lock.json, the lock's name", spec: () => intoSpec(intoKit()), found: 'Autopilot-Kit.lock.json', path: LOCK, text: '{}\n' },
];

for (const { name, spec, found, path, text, untracked = false } of SAME_NAME) {
  test(`TC-copy-case-clash-01 a file of the project whose name differs only in case from a file the copy writes stops the setup before any write and keeps its bytes: ${name}`, async () => {
    const project = mergedTeam(spec());
    const file = join(project.repo, found);
    if (untracked) {
      exclude(project.repo, found);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    } else commitFiles(project.repo, { [found]: text }, "Add the owner's file");

    await assertStopsWith(project, fileLine(found, path));

    assert.equal(readFileSync(file, 'utf8'), text);
    const names = readdirSync(dirname(file));
    assert.deepEqual([names.includes(basename(found)), names.includes(basename(path))], [true, false]);
  });
}

const FOLDERS = [
  { name: '(a) a plain file Bin', spec: () => loopSpecAt(BIN_LOOP), owned: 'Bin', clash: ['Bin', 'bin', BIN_LOOP] },
  { name: '(b) a folder Bin', spec: () => loopSpecAt(BIN_LOOP), owned: 'Bin/other.sh', clash: ['Bin', 'bin', BIN_LOOP] },
  { name: '(c) a folder Loop beside the one the kit is copied into', spec: () => intoSpec(intoKit()), owned: '.claude/skills/Loop/notes.md', clash: ['.claude/skills/Loop', '.claude/skills/loop', `${TO}SKILL.md`] },
  { name: '(d) a folder Sub under the same bin', spec: () => loopSpecAt('bin/sub/loop.sh'), owned: 'bin/Sub/x.sh', clash: ['bin/Sub', 'bin/sub', 'bin/sub/loop.sh'] },
];

for (const { name, spec, owned, clash } of FOLDERS) {
  test(`TC-copy-case-clash-02 a path of the project that differs only in case from a folder the copy needs stops the setup before any write and stays as it was: ${name}`, async () => {
    const project = mergedTeam(spec());
    commitFiles(project.repo, { [owned]: A_FILE }, "Add the owner's file");
    const [found, folder] = clash;

    await assertStopsWith(project, folderLine(...clash));

    const beside = readdirSync(dirname(join(project.repo, found)));
    assert.deepEqual([beside.includes(basename(found)), beside.includes(basename(folder))], [true, false]);
    if (owned !== found) assert.deepEqual(readdirSync(join(project.repo, found)), [basename(owned)]);
    assert.ok(statSync(join(project.repo, owned)).isFile());
    assert.equal(readFileSync(join(project.repo, owned), 'utf8'), A_FILE);
  });
}

test('TC-copy-case-clash-03 a case clash on the way to the first kit path stops with its own line, not with the other-bytes line of a later path', async () => {
  const project = mergedTeam(loopSpecAt(BIN_LOOP));
  commitFiles(project.repo, { Bin: A_FILE, 'Tasks.md': OWNERS }, "Add the owner's files");

  await assertStopsWith(project, folderLine('Bin', 'bin', BIN_LOOP));

  assert.equal(readFileSync(join(project.repo, 'Bin'), 'utf8'), A_FILE);
  assert.equal(readFileSync(join(project.repo, 'Tasks.md'), 'utf8'), OWNERS);
});

/** The merged team on `spec` with an excluded folder link at `link` to a folder outside the project that holds `text` at `held`; answers the project and that folder. */
function linkedOutside(spec, link, held, text) {
  const project = mergedTeam(spec);
  const outside = tempFolder('copied-into-outside-');
  mkdirSync(dirname(join(outside, held)), { recursive: true });
  writeFileSync(join(outside, held), text);
  exclude(project.repo, link);
  mkdirSync(dirname(join(project.repo, link)), { recursive: true });
  symlinkSync(outside, join(project.repo, link), 'junction');
  return { project, outside };
}

test("TC-copy-case-clash-03 a folder link Bin to an outside folder with the kit's bytes stops with the case line, and the outside folder stays as it was", async () => {
  const { project, outside } = linkedOutside(loopSpecAt(BIN_LOOP), 'Bin', 'loop.sh', LOOP_TEXT);

  await assertStopsWith(project, folderLine('Bin', 'bin', BIN_LOOP));

  assert.deepEqual(readdirSync(outside), ['loop.sh']);
  assert.equal(readFileSync(join(outside, 'loop.sh'), 'utf8'), LOOP_TEXT);
});

test('TC-copy-case-clash-03 a folder link at the exact .claude/skills to an outside folder holding Loop/ stops with the link line, since no folder is listed through a link', async () => {
  const { project, outside } = linkedOutside(intoSpec(intoKit()), '.claude/skills', 'Loop/notes.md', OWNERS);

  await assertStopsWith(project, `the project has a link at .claude/skills, on the way to ${TO} where the kit is copied, and nothing was written; the owner removes the link and runs the setup again`);

  assert.deepEqual(readdirSync(outside, { recursive: true }).sort(), ['Loop', join('Loop', 'notes.md')]);
  assert.equal(readFileSync(join(outside, 'Loop', 'notes.md'), 'utf8'), OWNERS);
});

test('TC-copy-case-clash-03 a project that tracks both tasks.md and Tasks.md stops with the line naming Tasks.md', { skip: ignoresCase() ? 'the file system here takes Tasks.md and tasks.md for one name; the cloud suite on Linux runs it' : false }, async () => {
  const project = mergedTeam(specOn(loopKit()));
  commitFiles(project.repo, { 'tasks.md': KIT_TASKS, 'Tasks.md': OWNERS }, "Add the owner's files");

  await assertStopsWith(project, fileLine('Tasks.md', 'tasks.md'));

  assert.equal(readFileSync(join(project.repo, 'tasks.md'), 'utf8'), KIT_TASKS);
  assert.equal(readFileSync(join(project.repo, 'Tasks.md'), 'utf8'), OWNERS);
});

test('a tracked Tasks.md a sparse checkout leaves off the disk stops the setup too, since the kit commit would hold tasks.md beside it', async () => {
  const project = mergedTeam(specOn(loopKit()));
  commitFiles(project.repo, { 'Tasks.md': OWNERS }, "Add the owner's file");
  git(['update-index', '--skip-worktree', 'Tasks.md'], project.repo);
  rmSync(join(project.repo, 'Tasks.md'));

  await assertStopsWith(project, fileLine('Tasks.md', 'tasks.md'));

  assert.deepEqual(readdirSync(project.repo).filter((name) => /^tasks\.md$/i.test(name)), []);
});

const COPIED_AS_BEFORE = [
  {
    name: '(a) a kit at its own paths beside names that differ in more than case',
    spec: () => loopAt(treeKit({ [BIN_LOOP]: LOOP_TEXT, 'tasks.md': KIT_TASKS }, [BIN_LOOP]), BIN_LOOP),
    own: { 'bin/other.sh': OWN_SCRIPT, 'docs/Tasks.md': OWNERS, 'Tasks.md.bak': OWNERS, bins: A_FILE },
    alike: {},
    copied: { [BIN_LOOP]: LOOP_TEXT, 'tasks.md': KIT_TASKS },
    runs: BIN_LOOP,
  },
  {
    name: "(b) a kit copied into a folder that holds one of its files at the kit's own path",
    spec: () => intoSpec(intoKit()),
    own: { '.claude/skills/Loop2/notes.md': OWNERS },
    alike: { [`${TO}tasks.md`]: KIT_TASKS },
    copied: Object.fromEntries(['SKILL.md', 'check.sh', 'loop.sh', 'tasks.md'].map((name) => [`${TO}${name}`, TEXTS[`skill/loop/${name}`]])),
    runs: `${TO}loop.sh`,
  },
];

for (const { name, spec, own, alike, copied, runs } of COPIED_AS_BEFORE) {
  test(`TC-copy-case-clash-04 a project whose paths are the kit's own or differ from them in more than case is copied as before: ${name}`, async () => {
    const { repo } = mergedTeam(spec());
    commitFiles(repo, { ...own, ...alike }, "Add the owner's files");

    const run = await runSetup(repo, namedSetup().env);

    assert.equal(run.status, 0, run.stdout + run.stderr);
    const kitCommit = git(['log', '-1', '--format=%H', BRANCH, '--', LOCK], repo);
    for (const [path, text] of Object.entries(copied)) assert.equal(String(bytesAt(repo, kitCommit, path)), text, path);
    assert.deepEqual(Object.keys(JSON.parse(String(bytesAt(repo, kitCommit, LOCK))).files), Object.keys(copied).sort());
    assert.equal(git(['ls-tree', kitCommit, '--', runs], repo).split(' ')[0], '100755');
    for (const [path, text] of Object.entries(own)) assert.equal(String(bytesAt(repo, BRANCH, path)), text, path);
    const low = git(['ls-tree', '-r', '--name-only', BRANCH], repo).split('\n').map((path) => path.toLowerCase());
    assert.equal(new Set(low).size, low.length);
  });
}
