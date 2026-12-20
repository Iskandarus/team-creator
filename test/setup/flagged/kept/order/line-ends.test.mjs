import { git, removeTempFolders } from '../../../../support.mjs';
import { commitAll, stoppedAfter } from './support.mjs';
import { BROKE, MINE, PUT_BACK, SAVED, assertStopped, failingWith, foundIn, noFound, savingAtTasks, textsIn, wholeKit } from '../support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { forkSpec as describedFork, mergedTeam } from '../../../../build/described-kit/support.mjs';
import { commitBoard } from '../../../../../setup/board/commit.mjs';
import { installByCommand } from '../../../../../setup/install/command/installer.mjs';
import { GO, repoHolding, textAt } from '../../../command-kit/instructions/support.mjs';
import { commandSpec, mergedWithEnv } from '../../../command-kit/support.mjs';
import { forkKit } from '../../../kit-check/named-kit.mjs';
import { listedTasks } from '../../../kit-task-list/support.mjs';
import { markKit, namedSetup } from '../../../named-kit/support.mjs';
import { runSetup } from '../../../support.mjs';
import { CONFIG, NOTES, REMOVED, headOf, holding } from '../../support.mjs';

after(removeTempFolders);

const CRLF = { '.gitattributes': '* text eol=crlf\n' };
const IGNORES = 'node_modules/\n';
/** Asserts that git sees `repo` on main with no change, so that a second run starts there. */
const assertClean = (repo) => assert.deepEqual([headOf(repo), git(['status', '--porcelain'], repo)], ['main', '']);

const NO_TASKS = `The setup stopped: git add failed: fatal: no tasks today${REMOVED}`;

test('TC-flagged-bytes-copy-09 (a) with line ends git converts, what was saved in a file of the team while the kit\'s own installer ran is kept, and not what git wrote over it', async () => {
  const { repo } = holding(mergedWithEnv(commandSpec(wholeKit())), CRLF);
  const before = textAt(repo, 'CLAUDE.md');
  assert.equal(before.includes('\r\n'), false);

  const run = await runSetup(repo, failingWith({ 'CLAUDE.md': SAVED }).env, GO);

  const folder = foundIn(repo);
  assertStopped(run, BROKE, PUT_BACK('CLAUDE.md', folder));
  assert.deepEqual(textsIn(folder), { 'CLAUDE.md': SAVED });
  assert.equal(textAt(repo, 'CLAUDE.md'), before);
  assertClean(repo);
});

/** The options of a kit whose own installer, the script `text` beside `repo`, runs in it. */
function scripted(repo, text) {
  const script = join(repo, '..', 'install.mjs');
  writeFileSync(script, text);
  return { run: `node ${script.replaceAll('\\', '/')}`, source: 'kit', tag: 'v1', commit: 'a'.repeat(40) };
}

test('TC-flagged-bytes-copy-09 (b) with line ends git converts, what was saved in the configuration once its board number is committed is kept, and not what git wrote over it', async () => {
  const repo = repoHolding(new Map([...Object.entries(CRLF), [CONFIG, '{\n  "project": {}\n}\n']]));

  const stop = await stoppedAfter(repo, async (undo) => {
    commitBoard(repo, { project: {} }, { board: { number: 7, title: 'Board', owner: 'o' }, kitBoard: null }, (files) => {
      undo.wrote = files;
    }, () => commitAll(repo, 'Point the kit at its board'));
    undo.hold();
    await installByCommand(repo, scripted(repo, `import { writeFileSync } from 'node:fs';\nwriteFileSync('${CONFIG}', ${JSON.stringify(SAVED)});\nprocess.exit(3);\n`), undo, () => {});
  }, [CONFIG]);

  const folder = foundIn(repo);
  assert.deepEqual(stop.listed, [PUT_BACK(CONFIG, folder)]);
  assert.deepEqual(textsIn(folder), { [CONFIG]: SAVED });
  assertClean(repo);
});

/** The team on a kit installed by its manifest that takes the first tasks, in a project whose line ends git converts and whose .gitignore lacks the line of the kit's state. */
const manifestProject = () => holding(mergedTeam(describedFork(forkKit((tree) => markKit(tree, '', { files: { 'tasks.md': '- [ ] one\n' } })), { tasks: listedTasks() })), { ...CRLF, '.gitignore': IGNORES, [NOTES]: '# Notes\n' });

test('TC-flagged-bytes-copy-09 (c) with line ends git converts, what the owner saved in .gitignore after the install is kept, and not what git wrote over it', async () => {
  const { repo } = manifestProject();
  const saving = savingAtTasks(namedSetup(), 'tasks.md', [NOTES, MINE], ['.gitignore', SAVED]);

  const run = await runSetup(repo, saving.env);

  const folder = foundIn(repo);
  assertStopped(run, NO_TASKS, PUT_BACK('.gitignore', folder));
  assert.deepEqual(textsIn(folder), { '.gitignore': SAVED });
  assert.equal(textAt(repo, '.gitignore'), IGNORES);
  assertClean(repo);
});

test('TC-flagged-bytes-copy-09 (d) with line ends git converts, a setup stopped after the install keeps nothing of a .gitignore nobody saved and says nothing of it', async () => {
  const { repo } = manifestProject();
  const saving = savingAtTasks(namedSetup(), 'tasks.md', [NOTES, MINE], ['README.md', textAt(repo, 'README.md')]);

  const run = await runSetup(repo, saving.env);

  assertStopped(run, NO_TASKS);
  noFound(repo);
  assert.equal(textAt(repo, '.gitignore'), IGNORES);
  assertClean(repo);
});
