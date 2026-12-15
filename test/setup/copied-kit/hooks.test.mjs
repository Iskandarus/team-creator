import { git, removeTempFolders, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { BRANCH, LOCK, namedSetup } from '../named-kit/support.mjs';
import { runSetup } from '../support.mjs';

after(removeTempFolders);

const HOOK = '.githooks/pre-commit';

/** Adds to the bare of the loop kit `kit` a commit on the branch hooks, the tree of A with a pre-commit hook that writes a marker file; answers the commit and the marker. */
function hookedCommit(kit) {
  const marker = join(tempFolder('copied-kit-hook-'), 'marker');
  const run = (args, input) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: kit.bare, input, encoding: 'utf8' }).trim();
  const blob = run(['hash-object', '-w', '--stdin'], `#!/bin/sh\nprintf ran > "${marker.replaceAll('\\', '/')}"\n`);
  const hooks = run(['mktree'], `100755 blob ${blob}\tpre-commit\n`);
  const entries = [run(['ls-tree', kit.commit]), `040000 tree ${hooks}\t.githooks`];
  const commit = run(['commit-tree', run(['mktree'], `${entries.join('\n')}\n`), '-p', kit.commit, '-m', 'hook that marks']);
  run(['update-ref', 'refs/heads/hooks', commit]);
  return { commit, marker };
}

test('a kit of copied files that copies a hook into the folder core.hooksPath names is committed with the hooks off, and none of its code runs', async () => {
  const kit = loopKit();
  const { commit, marker } = hookedCommit(kit);
  const project = mergedTeam(specOn({ ...kit, commit }, { install: { way: 'copy', files: ['loop.sh', 'tasks.md', HOOK] } }));
  git(['config', 'core.hooksPath', '.githooks'], project.repo);
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(git(['diff', '--name-only', 'main', BRANCH], project.repo).split('\n').sort(), [HOOK, LOCK, 'loop.sh', 'tasks.md']);
  assert.equal(existsSync(marker), false);
});
