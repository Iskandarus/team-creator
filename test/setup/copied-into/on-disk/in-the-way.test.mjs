import { commonDir, git, removeTempFolders, tempFolder } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, chmodSync, linkSync, mkdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, mergedTeam, specOn } from '../../../build/described-kit/support.mjs';
import { bytesAt } from '../../copied-kit/support.mjs';
import { loopKit } from '../../kit-profile/support.mjs';
import { BRANCH, LOCK, assertNothingWritten, namedSetup } from '../../named-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';
import { TEXTS, TO, intoKit, intoSpec, treeKit } from '../support.mjs';

after(removeTempFolders);

const LONG_AGO = new Date('2001-01-01T00:00:00Z');
const OWNERS = "- [ ] the owner's own\n";
const IN_THE_WAY = 'a file\n';
const SKILL = `${TO}SKILL.md`;
const LOOP = `${TO}loop.sh`;
const LOOP_TEXT = TEXTS['skill/loop/loop.sh'];
const KIT_TASKS = TEXTS['skill/loop/tasks.md'];
const BIN_LOOP = 'bin/loop.sh';

const hardLinkLine = (path) => `the project has a hard link at ${path}, where the kit copies a file, and nothing was written; the owner removes the link and runs the setup again`;
const inTheWayLine = (file, path) => `the project has a file at ${file}, where the kit needs a folder for ${path}, and nothing was written; the owner moves it aside on main and runs the setup again`;

/** Runs the setup on `project` and holds it to stopping with `line` last on stderr, with no raw EEXIST or ENOTDIR, having written nothing. */
async function assertStopsWith(project, line) {
  const stopped = { ...project, main: git(['rev-parse', 'main'], project.repo) };
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), line);
  assert.doesNotMatch(run.stderr, /EEXIST|ENOTDIR/);
  assertNothingWritten(stopped, fake);
  assert.equal(git(['status', '--porcelain'], project.repo), '');
}

/** What the setup must keep of the file at `file`: its bytes, its modification time and its mode. */
const kept = (file) => {
  const { mtime, mode } = statSync(file);
  return { bytes: readFileSync(file, 'utf8'), mtime: mtime.toISOString(), mode };
};

/** Writes `text` to `file` at mode 0644 with its time of change set to 2001-01-01, and answers what it holds then. */
function oldFile(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  chmodSync(file, 0o644);
  utimesSync(file, LONG_AGO, LONG_AGO);
  return kept(file);
}

/** Makes `path` of the project `repo`, which its own exclude rules then list, a second name of `other`. */
function hardLink(repo, other, path) {
  appendFileSync(join(commonDir(repo), 'info', 'exclude'), `/${path}\n`);
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  linkSync(other, join(repo, path));
}

/** A file outside the project holding `text` at mode 0644 and an old time of change, hard-linked at `path` of `repo`; answers its path and what it holds. */
function outsideLink(repo, path, text) {
  const other = join(tempFolder('copied-into-outside-'), 'other');
  const before = oldFile(other, text);
  hardLink(repo, other, path);
  return { other, before };
}

test("TC-copy-in-the-way-01 a hard link to an outside file with the kit's bytes where the copy writes a file stops the setup before any write, and the outside file keeps its bytes, mtime and mode", async () => {
  const examples = [
    { spec: () => intoSpec(intoKit()), path: LOOP, text: LOOP_TEXT },
    { spec: () => specOn(loopKit()), path: 'tasks.md', text: KIT_TASKS },
    { spec: () => intoSpec(intoKit()), path: LOCK, text: '{}\n' },
  ];
  for (const { spec, path, text } of examples) {
    const project = mergedTeam(spec());
    const { other, before } = outsideLink(project.repo, path, text);

    await assertStopsWith(project, hardLinkLine(path));

    assert.deepEqual(kept(other), before, path);
    assert.equal(before.mtime, LONG_AGO.toISOString());
  }
});

test('TC-copy-in-the-way-02 a hard link whose other name holds other bytes, or is a tracked file of the project, stops with the hard-link line, not the other-bytes line', async () => {
  const owners = mergedTeam(intoSpec(intoKit()));
  const { other, before } = outsideLink(owners.repo, `${TO}tasks.md`, OWNERS);

  await assertStopsWith(owners, hardLinkLine(`${TO}tasks.md`));

  assert.deepEqual(kept(other), before);

  const tracked = mergedTeam(intoSpec(intoKit()));
  commitFiles(tracked.repo, { 'docs/loop.sh': LOOP_TEXT }, 'Keep a copy of the loop');
  const docs = join(tracked.repo, 'docs', 'loop.sh');
  utimesSync(docs, LONG_AGO, LONG_AGO);
  hardLink(tracked.repo, docs, LOOP);
  const held = kept(docs);

  await assertStopsWith(tracked, hardLinkLine(LOOP));

  assert.deepEqual([kept(docs).bytes, kept(docs).mtime], [LOOP_TEXT, LONG_AGO.toISOString()]);
  assert.deepEqual(kept(docs), held);
});

/** The loop spec on `kit`, copied at its own paths, with its loop at `loop`. */
const loopAt = (kit, loop) => specOn(kit, {
  install: { way: 'copy', files: [loop, 'tasks.md'] },
  capabilities: { start: { commands: [{ run: `./${loop}`, held: loop }] } },
  beyond: [{ name: 'stop word', sentence: 'The loop ends at the stop word.', run: `./${loop} --stop`, held: loop }],
});

test('TC-copy-in-the-way-03 a tracked plain file bin where a kit copied at its own paths needs a folder stops the setup with a line of its own on every system, and bin stays a file', async () => {
  const examples = [
    { loop: BIN_LOOP, files: {} },
    { loop: 'bin/sub/loop.sh', files: {} },
    { loop: BIN_LOOP, files: { 'tasks.md': OWNERS } },
  ];
  for (const { loop, files } of examples) {
    const project = mergedTeam(loopAt(loopKit({ paths: { loop } }), loop));
    commitFiles(project.repo, { bin: IN_THE_WAY, ...files }, 'Add a file in the way');

    await assertStopsWith(project, inTheWayLine('bin', loop));

    assert.ok(statSync(join(project.repo, 'bin')).isFile(), loop);
    assert.equal(readFileSync(join(project.repo, 'bin'), 'utf8'), IN_THE_WAY);
  }
});

test('TC-copy-in-the-way-04 a tracked plain file at or on the way to the folder the kit is copied into stops the setup with a line of its own, and the file keeps its bytes', async () => {
  for (const file of ['.claude/skills', '.claude/skills/loop']) {
    const project = mergedTeam(intoSpec(intoKit()));
    commitFiles(project.repo, { [file]: IN_THE_WAY }, 'Add a file in the way');

    await assertStopsWith(project, inTheWayLine(file, SKILL));

    assert.ok(statSync(join(project.repo, file)).isFile(), file);
    assert.equal(readFileSync(join(project.repo, file), 'utf8'), IN_THE_WAY);
  }
});

test('TC-copy-in-the-way-06 a tracked folder where the kit copies a file stops with the other-bytes line, not the hard-link line, and the folder keeps its file', async () => {
  const kit = intoKit();
  const project = mergedTeam(intoSpec(kit));
  const folder = `${TO}tasks.md`;
  commitFiles(project.repo, { [`${folder}/x.md`]: OWNERS }, 'Add a folder in the way');

  await assertStopsWith(project, `the project already has ${folder} with other bytes than the kit at ${kit.commit} of ${kit.url}, and nothing was written; the owner moves them aside on main and runs the setup again`);

  assert.ok(statSync(join(project.repo, folder)).isDirectory());
  assert.equal(readFileSync(join(project.repo, folder, 'x.md'), 'utf8'), OWNERS);
});

/** The commit of the setup branch of `repo` that wrote the kit's lock. */
const kitCommitOf = (repo) => git(['log', '-1', '--format=%H', BRANCH, '--', LOCK], repo);

const modeAt = (repo, ref, path) => git(['ls-tree', ref, '--', path], repo).split(' ')[0];

test('TC-copy-in-the-way-05 a project whose folders on the way are folders and whose files there have one name each is copied as before', async () => {
  const intoCopied = { [SKILL]: TEXTS['skill/loop/SKILL.md'], [`${TO}check.sh`]: TEXTS['skill/loop/check.sh'], [LOOP]: LOOP_TEXT, [`${TO}tasks.md`]: KIT_TASKS };
  const examples = [
    { spec: () => intoSpec(intoKit()), own: { [`${TO}notes.md`]: 'the owner keeps notes\n' }, alike: { [`${TO}tasks.md`]: KIT_TASKS }, copied: intoCopied, runs: LOOP },
    { spec: () => loopAt(treeKit({ [BIN_LOOP]: LOOP_TEXT, 'tasks.md': KIT_TASKS }, [BIN_LOOP]), BIN_LOOP), own: { 'bin/other.sh': "#!/bin/sh\n# the owner's own\n" }, alike: {}, copied: { [BIN_LOOP]: LOOP_TEXT, 'tasks.md': KIT_TASKS }, runs: BIN_LOOP },
  ];
  for (const { spec, own, alike, copied, runs } of examples) {
    const { repo } = mergedTeam(spec());
    commitFiles(repo, { ...own, ...alike }, "Add the owner's files");

    const run = await runSetup(repo, namedSetup().env);

    assert.equal(run.status, 0, run.stderr);
    const kitCommit = kitCommitOf(repo);
    for (const [path, text] of Object.entries(copied)) assert.equal(String(bytesAt(repo, kitCommit, path)), text, path);
    assert.deepEqual(Object.keys(JSON.parse(String(bytesAt(repo, BRANCH, LOCK))).files), Object.keys(copied).sort());
    assert.equal(modeAt(repo, kitCommit, runs), '100755');
    for (const [path, text] of Object.entries(own)) assert.equal(String(bytesAt(repo, BRANCH, path)), text, path);
  }
});
