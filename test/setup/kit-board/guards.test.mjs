import { KIT_FILE, boardSpec } from './support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, mergedTeam } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders, tempFolder } from '../../support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { assertNothingWritten, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

/** Whether this machine lets a test make a symbolic link to a file. */
function canLink() {
  const folder = tempFolder('kit-board-link-');
  try {
    writeFileSync(join(folder, 'target'), '');
    symlinkSync(join(folder, 'target'), join(folder, 'link'), 'file');
    return true;
  } catch {
    return false;
  }
}

/** Runs the setup on `project` as main holds it now and holds it to stopping with `line` and writing nothing. */
async function assertStopsWith(project, line) {
  const { repo } = project;
  const main = git(['rev-parse', 'main'], repo);
  const fake = namedSetup();

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(lines(run.stderr).at(-1), line);
  assertNothingWritten({ ...project, main }, fake);
}

test('a kit configuration on main the setup cannot write the board number into stops it before anything is written', async () => {
  const project = mergedTeam(boardSpec(loopKit()));
  commitFiles(project.repo, { [KIT_FILE]: '[project]\nname = "csvtidy"\n\n[board]\nnumber = { value = 3 }\n' }, 'Keep the board inline');

  await assertStopsWith(project, `the kit's configuration ${KIT_FILE} writes board.number in a way the creator does not read, so the setup cannot point the kit at its board: the owner fixes it on main, and runs the setup again; nothing was changed.`);
});

test('a kit configuration on main that is a link stops the setup before it writes through it', { skip: !canLink() && 'this machine makes no symbolic links' }, async () => {
  const project = mergedTeam(boardSpec(loopKit()));
  const { repo } = project;
  const outside = join(tempFolder('kit-board-outside-'), 'config.toml');
  writeFileSync(outside, '[project]\nname = "csvtidy"\n');
  rmSync(join(repo, KIT_FILE));
  mkdirSync(join(repo, 'loop'), { recursive: true });
  symlinkSync(outside, join(repo, KIT_FILE), 'file');
  git(['add', '--', KIT_FILE], repo);
  git(['commit', '-q', '-m', 'Point the configuration elsewhere'], repo);
  git(['push', '-q', 'origin', 'main'], repo);

  await assertStopsWith(project, `${KIT_FILE} is no plain file of the project, or is reached through a link, so the setup does not write the board number into it; nothing was changed.`);
});
