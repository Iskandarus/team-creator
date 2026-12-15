import { entrySpec } from './support.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { mergedTeam } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders, tempFolder } from '../../support.mjs';
import { bytesAt } from '../copied-kit/support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { BRANCH, namedSetup } from '../named-kit/support.mjs';
import { runSetup } from '../support.mjs';

after(removeTempFolders);

const HOOK = '.githooks/pre-commit';
const KEPT_TITLE = "Keep $$ and $' as typed";
const FILED = "- [ ] one\n- [ ] Read a CSV file and print its rows\n- [ ] Keep $$ and $' as typed\n- [ ] Describe the options in the README\n";

/** Adds to the bare of the loop kit `kit` a commit on the branch hooks, the tree of A with a pre-commit hook that writes a marker file; answers the commit and the marker. */
function hookedCommit(kit) {
  const marker = join(tempFolder('kit-task-list-hook-'), 'marker');
  const run = (args, input) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: kit.bare, input, encoding: 'utf8' }).trim();
  const blob = run(['hash-object', '-w', '--stdin'], `#!/bin/sh\nprintf ran > "${marker.replaceAll('\\', '/')}"\n`);
  const hooks = run(['mktree'], `100755 blob ${blob}\tpre-commit\n`);
  const entries = [run(['ls-tree', kit.commit]), `040000 tree ${hooks}\t.githooks`];
  const commit = run(['commit-tree', run(['mktree'], `${entries.join('\n')}\n`), '-p', kit.commit, '-m', 'hook that marks']);
  run(['update-ref', 'refs/heads/hooks', commit]);
  return { commit, marker };
}

/** The spec of `kit` at `commit`, copying the hook too, whose second first task is `KEPT_TITLE`. */
function hookedSpec(kit, commit) {
  const spec = entrySpec({ ...kit, commit }, { install: { way: 'copy', files: ['loop.sh', 'tasks.md', HOOK] } });
  const firstTasks = spec.firstTasks.map((task, index) => (index === 1 ? { ...task, title: KEPT_TITLE } : task));
  return { ...spec, firstTasks };
}

test('TC-kit-task-list-setup-05 the tasks commit keeps the titles as typed, ends the last line of the list first, and runs no hook the kit copied', async () => {
  const kit = loopKit({ tasks: '- [ ] one' });
  const { commit, marker } = hookedCommit(kit);
  const project = mergedTeam(hookedSpec(kit, commit));
  git(['config', 'core.hooksPath', '.githooks'], project.repo);

  const run = await runSetup(project.repo, namedSetup().env);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(String(bytesAt(project.repo, BRANCH, 'tasks.md')), FILED);
  assert.equal(existsSync(marker), false);
});
