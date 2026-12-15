import { forkOnlyCommit } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, test } from 'node:test';
import { mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { assertNothingWritten, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

test('TC-copied-kit-setup-04 a kit pinned at a commit only a fork holds stops the setup before any write, and none of its code runs', async () => {
  const loop = loopKit();
  const { commit, marker } = forkOnlyCommit(loop);
  assert.equal(git(['config', 'uploadpack.allowAnySHA1InWant'], loop.bare), 'true');
  const kit = { ...loop, commit };
  const project = mergedTeam(specOn(kit));
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `the kit at ${commit} of ${kit.url} is on no branch and no tag of its source, and nothing was written`);
  assertNothingWritten(project, fake);
  assert.equal(existsSync(marker), false);
});
