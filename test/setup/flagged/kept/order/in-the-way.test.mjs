import { git, removeTempFolders, tempFolder } from '../../../../support.mjs';
import { STOPPED, commitAll, scripted, stoppedAfter } from './support.mjs';
import { MINE, NO_LINKS, PUT_BACK, foundIn, textsIn } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { installByCommand } from '../../../../../setup/install/command/installer.mjs';
import { holdStateLine } from '../../../../../setup/install/manifest/state-line.mjs';
import { copiesOf } from '../../../../../setup/undo/copies.mjs';
import { repoHolding, textAt, writeFiles } from '../../../command-kit/instructions/support.mjs';

after(removeTempFolders);

const KEPT_BRANCH = 'The setup stopped: a later step failed; the branch creator/setup-kit is kept, and a second run stops at it until the owner deletes it';
const KIT = 'kit/a.md';

/** Commits the new file KIT of a kit on the setup branch of `repo`, as an install tells `undo`. */
function installKit(repo, undo) {
  writeFiles(repo, [[KIT, 'kit\n']]);
  undo.fresh = [KIT];
  undo.wrote = new Map([[KIT, Buffer.from('kit\n')]]);
  commitAll(repo);
}

test('TC-flagged-bytes-copy-11 a file the owner put where a tracked file had its folder is kept before the undo puts the folder back', async () => {
  const repo = repoHolding(new Map([['docs/a.md', 'a\n'], ['docs/b.md', 'b\n']]));

  const stop = await stoppedAfter(repo, () => {
    rmSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(join(repo, 'docs'), MINE);
  });

  const folder = foundIn(repo);
  assert.deepEqual([stop.message, stop.listed], [STOPPED, [PUT_BACK('docs', folder)]]);
  assert.deepEqual(textsIn(folder), { docs: MINE });
  assert.deepEqual([textAt(repo, 'docs/a.md'), git(['status', '--porcelain'], repo)], ['a\n', '']);
});

test('a file the owner put where a committed file of the kit had its folder is kept when the setup is undone', async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));

  const stop = await stoppedAfter(repo, (undo) => {
    installKit(repo, undo);
    rmSync(join(repo, 'kit'), { recursive: true });
    writeFileSync(join(repo, 'kit'), MINE);
  });

  const folder = foundIn(repo);
  assert.deepEqual([stop.message, stop.listed], [STOPPED, [PUT_BACK('kit', folder)]]);
  assert.deepEqual(textsIn(folder), { kit: MINE });
});

test('a folder with files of the owner where a committed file of the kit was stays when the setup is undone', async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));

  const stop = await stoppedAfter(repo, (undo) => {
    installKit(repo, undo);
    rmSync(join(repo, KIT));
    writeFiles(repo, [[`${KIT}/mine.md`, MINE]]);
  });

  assert.ok(stop.message.includes(`; the setup could not put back ${KIT}`), stop.message);
  assert.equal(textAt(repo, `${KIT}/mine.md`), MINE);
});

test('a repository the owner cloned where git tracks a file stays when the setup is undone, and the file is named', async () => {
  const repo = repoHolding(new Map([['lib', 'l\n']]));

  const stop = await stoppedAfter(repo, () => {
    rmSync(join(repo, 'lib'));
    mkdirSync(join(repo, 'lib'));
    git(['init', '-q'], join(repo, 'lib'));
    writeFileSync(join(repo, 'lib', 'mine.md'), MINE);
  });

  assert.equal(stop.message, `${STOPPED}; the setup could not put back lib`);
  assert.equal(textAt(repo, 'lib/mine.md'), MINE);
});

test('a file git ignores that the owner put where the branch took one away that main holds is not written over by the switch back, and the stop says why and how the owner switches', async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n'], ['x.log', 'main\n']]));
  writeFileSync(join(repo, '.gitignore'), '*.log\n');
  commitAll(repo, 'Ignore the logs');

  const stop = await stoppedAfter(repo, () => {
    rmSync(join(repo, 'x.log'));
    commitAll(repo);
    writeFileSync(join(repo, 'x.log'), MINE);
  });

  const [, kept, words] = /^(.*); the setup could not switch back to main: (.+); the owner switches there with git switch --no-overwrite-ignore main, which writes over no file git ignores; the setup could not delete the branch creator\/setup-kit$/.exec(stop.message) ?? [];
  assert.equal(kept, KEPT_BRANCH, stop.message);
  assert.match(words, /x\.log/);
  assert.equal(textAt(repo, 'x.log'), MINE);
});

test('what the owner saved in a committed file of the kit that cannot be kept stays when the setup is undone', async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));

  const stop = await stoppedAfter(repo, (undo) => {
    installKit(repo, undo);
    writeFileSync(join(repo, KIT), MINE);
    undo.copies.found.copy = () => false;
  });

  assert.equal(stop.message, `${KEPT_BRANCH}; the setup could not remove ${KIT}; the setup could not switch back to main, which would write over ${KIT}; the setup could not delete the branch creator/setup-kit`);
  assert.equal(textAt(repo, KIT), MINE);
});

test('the undo puts .gitignore back in the place of a link the owner put there, and writes nothing through it', { skip: NO_LINKS }, () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));
  writeFileSync(join(repo, '.gitignore'), 'node_modules/\n');
  const copies = copiesOf(repo);
  const back = holdStateLine(repo, [{ path: '.gitignore', bytes: Buffer.from('node_modules/\n.autopilot/\n') }], copies);
  const shared = join(tempFolder('shared-'), 'ignores');
  writeFileSync(shared, MINE);
  rmSync(join(repo, '.gitignore'));
  symlinkSync(shared, join(repo, '.gitignore'));

  assert.deepEqual(back(true), []);

  assert.deepEqual([textAt(repo, '.gitignore'), readFileSync(shared, 'utf8')], ['node_modules/\n', MINE]);
  assert.equal(lstatSync(join(repo, '.gitignore')).isSymbolicLink(), false);
});

test("a file of the team the kit's own installer renamed only by case comes back, and is not removed as a new file where the file system takes both names for one", async (t) => {
  const repo = repoHolding(new Map([['README.md', 'r\n'], ['CLAUDE.md', 'c\n']]));
  if (!existsSync(join(repo, '.GIT'))) return t.skip('this file system tells names apart by case');
  const script = "import { renameSync } from 'node:fs';\nrenameSync('CLAUDE.md', 'claude.md');\nprocess.exit(3);\n";

  const stop = await stoppedAfter(repo, (undo) => installByCommand(repo, scripted(repo, script), undo, () => {}));

  assert.equal(stop.message.includes('could not'), false, stop.message);
  assert.deepEqual([textAt(repo, 'CLAUDE.md'), git(['status', '--porcelain'], repo)], ['c\n', '']);
});
