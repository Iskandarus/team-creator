import { git, removeTempFolders, tempFolder } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { BRANCH } from '../../named-kit/support.mjs';
import { runSetup } from '../../support.mjs';
import { commandKit, commandSetup, commandSpec, mergedWithEnv } from '../support.mjs';

after(removeTempFolders);

const GO = ['--run-installer'];

/** 2000 paths, each `name` gives the number it is passed, 0000 to 1999. */
const numbered = (name) => Array.from({ length: 2000 }, (_, n) => name(String(n).padStart(4, '0')));

const RUNNING = [...numbered((n) => `many/run/kit-script-with-a-long-name-${n}.sh`), 'odd/with space.sh', 'odd/-lead.sh'];
const STILL = numbered((n) => `many/still/kit-note-with-a-long-name-${n}.md`);

const textsOf = (paths) => new Map(paths.map((path) => [path, `${path}\n`]));

/** A folder holding each of `paths` with its own path as text, at `mode`, for the installer to copy. */
function folderOf(paths, mode) {
  const folder = join(tempFolder('many-modes-'), 'files');
  for (const path of paths) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), `${path}\n`);
    chmodSync(join(folder, path), mode);
  }
  return folder;
}

/** The mode of each path of the setup branch of `repo`. */
const modesOnBranch = (repo) => new Map(git(['ls-tree', '-r', '-z', BRANCH], repo).split('\0').filter(Boolean).map((entry) => [entry.slice(entry.indexOf('\t') + 1), entry.split(' ')[0]]));

/** Runs the setup on a project whose kit tree holds `paths`, those of `running` running, after `fileMode`, with the installer copying `paths` at `mode` on disk; asserts every path of `paths` is on the branch at `expected`. */
async function assertCommittedAt({ paths, running, fileMode, mode, expected }) {
  assert.ok(paths.join(' ').length > 2 * 32767);
  const project = mergedWithEnv(commandSpec(commandKit({ files: textsOf(paths), running })));
  git(['config', 'core.fileMode', fileMode], project.repo);
  const fake = commandSetup({ KIT_INSTALL_COPY: folderOf(paths, mode) });

  const run = await runSetup(project.repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr.slice(-3000));
  const modes = modesOnBranch(project.repo);
  assert.deepEqual(paths.filter((path) => modes.get(path) !== expected), []);
  assert.equal(paths.length, paths.filter((path) => modes.has(path)).length);
}

test('TC-setup-path-lists-01 the setup commits each file the installer wrote at the mode of the kit tree, its paths given to git on stdin', { concurrency: 2 }, async (t) => {
  const running = t.test('(a) 2002 files the tree holds as running, with core.fileMode false', async () => {
    await assertCommittedAt({ paths: RUNNING, running: RUNNING, fileMode: 'false', mode: 0o644, expected: '100755' });
  });
  const still = t.test('(b) 2000 files the tree holds as not running, left at 0755 on disk, with core.fileMode true', async () => {
    await assertCommittedAt({ paths: STILL, running: [], fileMode: 'true', mode: 0o755, expected: '100644' });
  });
  await Promise.all([running, still]);
});
