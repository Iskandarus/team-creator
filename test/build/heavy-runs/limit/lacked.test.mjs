import { projectWithOrigin, removeTempFolders, tempFolder } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { mergedProject } from '../../../edit/support.mjs';
import { fakeKit } from '../../../setup/kit-check/support.mjs';
import { ASKED, OWNERS_KIT, assertStopped, buildWith, installWithout, listed, ranMarker, without } from '../../kit-settings/support.mjs';
import { cloudSpec, limitedSpec } from '../support.mjs';

after(removeTempFolders);

const LIMIT = 'checks.localLimitMinutes';
const HELD = ASKED.filter((name) => name !== LIMIT);

const newMarker = () => join(tempFolder('limit-marker-'), 'marker');

function assertBuilds(spec, repo, standIn) {
  const run = buildWith(spec, repo, standIn);
  assert.equal(run.status, 0, run.stderr);
}

test('TC-local-limit-04 a kit with the choice and without the limit stops a build with the limit alone', () => {
  const marker = newMarker();
  const { url } = fakeKit('v14', { change: without([LIMIT], marker) });
  const kit = { source: OWNERS_KIT, ref: 'v14' };

  assertStopped(limitedSpec(10, { kit }), `the kit at v14 of ${OWNERS_KIT} has no setting ${LIMIT}, and nothing was written: leave it out of the team spec, or name a kit that has it`, { standIn: url });

  const { repo } = projectWithOrigin();
  const answer = listed(repo, ['--from', OWNERS_KIT, '--ref', 'v14'], url);
  assert.deepEqual(answer, { status: 0, ok: true, settings: HELD, lacks: [LIMIT] });
  assert.ok(answer.settings.includes('checks.runOn'));
  assertBuilds(cloudSpec({ kit }), repo, url);
  assert.equal(ranMarker(marker), false);
});

test('TC-local-limit-04 an edit with the limit stops on a project whose installed kit lacks it', () => {
  const marker = newMarker();
  const { repo } = mergedProject(cloudSpec());
  installWithout(repo, [LIMIT], marker);

  assertStopped(limitedSpec(10), `the kit installed in the project has no setting ${LIMIT}, and nothing was written: the owner updates the kit first, or ${LIMIT} is left out of the team spec`, { repo });

  assert.deepEqual(listed(repo), { status: 0, ok: true, settings: HELD, lacks: [LIMIT] });
  assertBuilds(cloudSpec(), repo);
  assert.equal(ranMarker(marker), false);
});
