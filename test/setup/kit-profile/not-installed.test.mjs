import { ghCalls, git, lines, runSetup, setupEnvironment, setupRecord } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { branchesOf, removeTempFolders } from '../../support.mjs';
import { statusOf } from '../kit-check/named-kit.mjs';
import { loopKit } from './support.mjs';

after(removeTempFolders);

test('TC-described-kit-07 the setup of a team on a described kit changes nothing and says why', async () => {
  const { repo, origin, main } = mergedTeam(specOn(loopKit()));
  const fake = setupEnvironment();

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), "The team runs on a kit described by a profile, which the setup does not install yet: the owner installs it by the kit's own instructions. Nothing was changed.");
  assert.equal(run.stdout, '');
  assert.deepEqual(ghCalls(fake.log), []);
  assert.deepEqual(branchesOf(repo), ['main']);
  assert.equal(setupRecord(repo), null);
  assert.deepEqual([statusOf(repo), git(['rev-parse', 'main'], repo), git(['rev-parse', 'main'], origin)], ['', main, main]);
});
