import { IGNORE_FILE, commitIgnores, refuseCommit } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { commitFiles, forkSpec, loopSpec, mergedTeam } from '../../build/described-kit/support.mjs';
import { branchesOf, git, removeTempFolders } from '../../support.mjs';
import { ownersHook } from '../flagged/support.mjs';
import { forkKit, statusOf } from '../kit-check/named-kit.mjs';
import { KEYS } from '../kit-profile/support.mjs';
import { listedTasks } from '../kit-task-list/support.mjs';
import { namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const SKILL = '.claude/skills/autopilot/SKILL.md';
const FILED = 'File the first tasks';
const LACKED = Object.fromEntries(KEYS.map((key) => [key, 'lacks']));
const REFUSED = 'The setup stopped: git commit failed';
const UNDONE = '; the branch creator/setup-kit was removed, and a second run ';

let kit;
before(() => {
  kit = forkKit((tree) => {
    tree.write('kit/tasks.md', '- [ ] one\n');
    tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, 'tasks.md'] }));
  });
});

/** The loop team merged on the kit with a manifest and a task file, main holding `ignores` as its .gitignore, or none for null. */
function projectIgnoring(ignores) {
  const { repo } = mergedTeam(loopSpec(forkSpec(kit, { ...LACKED, start: { commands: [{ run: '/autopilot', held: SKILL }] }, tasks: listedTasks() }).kit));
  commitFiles(repo, { '.mcp.json': '{}\n', [IGNORE_FILE]: 'out/\n' }, 'Add the MCP servers');
  return { repo, main: commitIgnores(repo, ignores) };
}

const ignoresOf = (repo) => (existsSync(join(repo, IGNORE_FILE)) ? readFileSync(join(repo, IGNORE_FILE), 'utf8') : null);

function assertUndone({ repo, main }, run, ignores, stop) {
  assert.equal(run.status, 1, run.stdout);
  const last = lines(run.stderr).at(-1);
  assert.ok(last.startsWith(stop), run.stderr);
  assert.ok(last.includes(UNDONE), run.stderr);
  assert.equal(last.includes('the setup could not'), false, last);
  assert.equal(git(['branch', '--show-current'], repo), 'main');
  assert.equal(git(['rev-parse', 'main'], repo), main);
  assert.deepEqual(branchesOf(repo), ['main']);
  assert.equal(ignoresOf(repo), ignores);
  assert.equal(statusOf(repo), '');
}

for (const [name, ignores] of [['(a) a .gitignore without the line of the state folder', 'dist/\n'], ['(b) no .gitignore', null]]) {
  test(`TC-kit-pin-v14-08 a refused commit of the first tasks, after the kit commit, is undone back to main: ${name}`, async () => {
    const project = projectIgnoring(ignores);
    refuseCommit(project.repo, FILED);

    const run = await runSetup(project.repo, namedSetup().env);

    assertUndone(project, run, ignores, REFUSED);
  });

  test(`a stop at the task file flagged after the kit commit is undone back to main: ${name}`, async () => {
    const project = projectIgnoring(ignores);
    ownersHook(project.repo, 'post-commit', 'git update-index --skip-worktree tasks.md');

    const run = await runSetup(project.repo, namedSetup().env);

    assertUndone(project, run, ignores, 'the setup or the install of the kit writes over tasks.md');
  });
}

test('a .gitignore the project keeps out of git loses the line the install added when the commit of the first tasks is refused', async () => {
  const project = projectIgnoring(null);
  writeFileSync(join(project.repo, '.git', 'info', 'exclude'), `${IGNORE_FILE}\n`);
  writeFileSync(join(project.repo, IGNORE_FILE), 'dist/\n');
  refuseCommit(project.repo, FILED);

  const run = await runSetup(project.repo, namedSetup().env);

  assertUndone(project, run, 'dist/\n', REFUSED);
});
