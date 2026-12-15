import { GO, KIT_FILES, assertUndone, changedOnBranch, installing, projectState, textAt } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { git, removeTempFolders } from '../../../support.mjs';
import { commitFiles } from '../../../build/described-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';
import { RUN, commandKit, commandSpec, mergedWithEnv } from '../support.mjs';

after(removeTempFolders);

const MAIN_SERVERS = '{"mcpServers":{}}\n';
const SERVERS = '{"mcpServers":{"kit":{"command":"kit-mcp"}}}\n';
const NOTES = '# Notes\n';
const ALSO_WROTE = 'The installer also wrote';
const REMOVED = '; the branch creator/setup-kit was removed, and a second run stops the same way until the installer or the flag changes';

/** The stop at an installer that changed tracked files the clone marks for git to take as unchanged, `paths` sorted, with the note of the undo. */
const FLAGGED = (paths) => `the kit's installer ${RUN} changed ${[...paths].sort().join(', ')}, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged); the setup put back what the project had there and takes no such file${REMOVED}`;

/** The tag `git ls-files -v` gives `path` in `repo`. */
const tagOf = (repo, path) => git(['ls-files', '-v', '--', path], repo).split(' ')[0];

/** The merged team with `path` committed on main as `text` and marked by `flag` of git update-index. */
function flaggedProject(path, text, flag) {
  const { repo } = mergedWithEnv(commandSpec(commandKit()));
  commitFiles(repo, { [path]: text }, `Add ${path}`);
  git(['update-index', flag, '--', path], repo);
  return repo;
}

test('TC-installer-instruction-files-07 an installer that rewrites a tracked file the clone marks as unchanged stops the setup, which puts back its bytes and keeps its flag', async () => {
  const cases = [
    ['skip-worktree', '.mcp.json', MAIN_SERVERS, SERVERS, '--skip-worktree', 'S'],
    ['assume-unchanged', '.mcp.json', MAIN_SERVERS, SERVERS, '--assume-unchanged', 'h'],
    ['assume-unchanged on any tracked file', 'docs/notes.md', NOTES, `${NOTES}More.\n`, '--assume-unchanged', 'h'],
  ];
  for (const [name, path, had, rewritten, flag, tag] of cases) {
    const repo = flaggedProject(path, had, flag);
    assert.equal(tagOf(repo, path), tag, name);
    const before = projectState(repo);
    const fake = installing({ KIT_INSTALL_EXTRA: { [path]: rewritten } });

    assertUndone(await runSetup(repo, fake.env, GO), FLAGGED([path]), repo, before, fake, name);
    assert.equal(textAt(repo, path), had, name);
    assert.equal(tagOf(repo, path), tag, name);
  }
});

test('TC-installer-instruction-files-07 a flagged tracked file the installer leaves alone changes nothing', async () => {
  const repo = flaggedProject('.mcp.json', MAIN_SERVERS, '--skip-worktree');
  const fake = installing({});

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(changedOnBranch(repo), [...KIT_FILES].sort());
  assert.equal(fake.model().pulls[0].body.split('\n')[0], '## What changed');
  assert.deepEqual(lines(run.stdout).filter((line) => line.includes('.mcp.json') || line.startsWith(ALSO_WROTE)), [], run.stdout);
  assert.equal(textAt(repo, '.mcp.json'), MAIN_SERVERS);
  assert.equal(tagOf(repo, '.mcp.json'), 'S');
});
