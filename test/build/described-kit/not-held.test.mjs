import { NO_COMMIT, buildOn, commitFiles, forkSpec, goProject, markedLoop, specOn } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { RELAY, forkKit, hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { markModules } from '../../setup/kit-check/support.mjs';
import { loopKit } from '../../setup/kit-profile/support.mjs';
import { git, removeTempFolders, tempFolder } from '../../support.mjs';

after(removeTempFolders);

/** Builds `spec` on the project and holds the run to a stop with `text` alone and nothing written. */
function assertStops(spec, text, { repo } = goProject()) {
  const main = git(['rev-parse', 'main'], repo);

  const run = buildOn(repo, spec);

  assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', `${text}\n`]);
  assert.deepEqual([statusOf(repo), git(['rev-parse', 'main'], repo), hasCreatorFolder(repo), run.left], ['', main, false, []]);
}

test('TC-described-kit-05 a kit without a file its profile names stops the build, and none of its code runs', () => {
  const marker = join(tempFolder('described-marker-'), 'marker');
  const kit = forkKit((tree) => {
    tree.remove(RELAY);
    markModules(tree, 'kit/scripts/', marker);
  });

  assertStops(forkSpec(kit), `the kit at v3 of ${kit.url} is not as its profile describes it, and nothing was written; it does not hold:\n- longRuns: scripts/autopilot/relay.mjs`);
  assert.equal(existsSync(marker), false);
});

test('TC-described-kit-05 a kit at a commit its source does not have stops the build with the reason', () => {
  const kit = { ...loopKit(), commit: NO_COMMIT };

  assertStops(specOn(kit), `the kit at ${NO_COMMIT} of ${kit.url} cannot be read, and nothing was written: the commit ${NO_COMMIT} cannot be read from ${kit.url}`);
});

test('TC-described-kit-05 a project that tracks files in the state folder of the kit stops the build', () => {
  const { marker, kit } = markedLoop();
  const project = goProject();
  commitFiles(project.repo, { '.loop/notes.md': 'notes\n' }, 'Add the notes');

  assertStops(specOn(kit), "git tracks files in .loop/, which the profile names as the kit's state; nothing was written", project);
  assert.equal(existsSync(marker), false);
});

test('an answer the loader of the default kit refuses stops a described kit before it is fetched', () => {
  const spec = specOn({ ...loopKit(), commit: NO_COMMIT });

  assertStops({ ...spec, testCases: { folders: [] } }, 'team spec: testCases.folders must be a list that is not empty.');
});
