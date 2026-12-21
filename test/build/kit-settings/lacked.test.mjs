import { projectWithOrigin, removeTempFolders, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { mergedProject } from '../../edit/support.mjs';
import { forkKit } from '../../setup/kit-check/named-kit.mjs';
import { PINNED_TAG, fakeKit } from '../../setup/kit-check/support.mjs';
import { profileFile, shippedProfile } from '../../setup/kit-profile/support.mjs';
import { forkSpec, markedLoop, specOn } from '../described-kit/support.mjs';
import { ASKED, OWNERS_KIT, assertStopped, buildWith, installWithout, listed, ranMarker, specWith, without } from './support.mjs';

after(removeTempFolders);

const TASKS = { tasks: { atOnce: 5 } };
const CUT = ['tasks.atOnce'];

const newMarker = () => join(tempFolder('kit-settings-marker-'), 'marker');
const kitLine = (pin, source, settings) => `the kit at ${pin} of ${source} has no setting ${settings}, and nothing was written: leave it out of the team spec, or name a kit that has it`;
const installedLine = (settings) => `the kit installed in the project has no setting ${settings}, and nothing was written: the owner updates the kit first, or ${settings} is left out of the team spec`;

const others = (lacked) => ASKED.filter((name) => !lacked.includes(name));

function assertBuilds(spec, repo, standIn) {
  const run = buildWith(spec, repo, standIn);
  assert.equal(run.status, 0, run.stderr);
}

test('TC-tasks-at-once-04 (a) the default kit at an older tag without the setting stops the build, and a spec without the field is read at that tag and builds', () => {
  const marker = newMarker();
  const { url } = fakeKit('v12', { change: without(CUT, marker) });
  const kit = { source: OWNERS_KIT, ref: 'v12' };

  assertStopped(specWith({ kit, ...TASKS }), kitLine('v12', OWNERS_KIT, 'tasks.atOnce'), { standIn: url });

  const { repo } = projectWithOrigin();
  assert.deepEqual(listed(repo, ['--from', OWNERS_KIT, '--ref', 'v12'], url), { status: 0, ok: true, settings: others(CUT), lacks: CUT });
  assertBuilds(specWith({ kit }), repo, url);
  assert.equal(ranMarker(marker), false);
});

test('TC-tasks-at-once-04 (b) a fit fork without the setting stops the build', () => {
  const marker = newMarker();
  const { url } = forkKit(without(CUT, marker));
  const kit = { source: url, ref: 'v3' };

  assertStopped(specWith({ kit, ...TASKS }), kitLine('v3', url, 'tasks.atOnce'));

  const { repo } = projectWithOrigin();
  assert.deepEqual(listed(repo, ['--from', url, '--ref', 'v3']), { status: 0, ok: true, settings: others(CUT), lacks: CUT });
  assertBuilds(specWith({ kit }), repo);
  assert.equal(ranMarker(marker), false);
});

test('TC-tasks-at-once-04 (c) a described kit whose profile does not name the default loader has no setting at all', () => {
  const { marker, kit } = markedLoop();
  const spec = specOn(kit);

  assertStopped({ ...spec, ...TASKS }, kitLine(kit.commit, kit.url, 'tasks.atOnce'));

  const { repo } = projectWithOrigin();
  assert.deepEqual(listed(repo, ['--profile', profileFile(spec.kit.profile)]), { status: 0, ok: true, settings: [], lacks: ASKED });
  assertBuilds(spec, repo);
  assert.equal(ranMarker(marker), false);
});

for (const [name, projectOf] of [['a first build', projectWithOrigin], ['an edit', () => mergedProject(specWith())]]) {
  test(`TC-tasks-at-once-04 (d) a kit installed in the project without the setting stops ${name}`, () => {
    const marker = newMarker();
    const { repo } = projectOf();
    installWithout(repo, CUT, marker);

    assertStopped(specWith(TASKS), installedLine('tasks.atOnce'), { repo });

    assert.deepEqual(listed(repo), { status: 0, ok: true, settings: others(CUT), lacks: CUT });
    assertBuilds(specWith(), repo);
    assert.equal(ranMarker(marker), false);
  });
}

test('TC-tasks-at-once-04 the pinned kit has every setting: named by its own tag it asks nothing, and with no kit named only its tag list is asked', () => {
  const marker = newMarker();
  const { url } = fakeKit(PINNED_TAG, { change: without(CUT, marker) });
  const { repo } = projectWithOrigin();

  for (const args of [[], ['--from', OWNERS_KIT, '--ref', PINNED_TAG], ['--profile', profileFile(shippedProfile())]]) {
    assert.deepEqual(listed(repo, args, url), { status: 0, ok: true, settings: ASKED, lacks: [] }, args.join(' '));
  }
  assertBuilds(specWith({ kit: { source: OWNERS_KIT, ref: PINNED_TAG }, ...TASKS }), repo, url);
  assertBuilds(specWith(TASKS), projectWithOrigin().repo, url);
  assert.equal(ranMarker(marker), false);
});

test('a kit at a tag that cannot be read stops a build with the field by its own line, and the list says why', () => {
  const { repo } = projectWithOrigin();
  const { url } = forkKit();

  const answer = listed(repo, ['--from', url, '--ref', 'v99']);
  assert.deepEqual([answer.status, answer.ok], [1, false]);
  assert.match(answer.reason, /v99/);

  const run = buildWith(specWith({ kit: { source: OWNERS_KIT, ref: 'v12' }, ...TASKS }), repo);
  assert.equal(run.status, 1);
  assert.equal(run.stdout, '');
  assert.ok(run.stderr.startsWith(`the kit at v12 of ${OWNERS_KIT} cannot be read, and nothing was written: `), run.stderr);
});

test('a kit whose tasks run one at a time has no number of tasks at once', () => {
  const profile = shippedProfile();
  const capabilities = { ...profile.capabilities, worktrees: 'lacks', testers: 'lacks' };
  const { repo } = projectWithOrigin();

  assert.deepEqual(listed(repo, ['--profile', profileFile({ ...profile, capabilities })]), { status: 0, ok: true, settings: others(CUT), lacks: CUT });
});

test('TC-lifted-bans-08 a kit without long runs has no command to open for them', () => {
  const kit = forkKit();
  const spec = forkSpec(kit, { longRuns: 'lacks' });
  const { repo } = projectWithOrigin();

  assert.deepEqual(listed(repo, ['--profile', profileFile(spec.kit.profile)]), { status: 0, ok: true, settings: others(['liftedBans']), lacks: ['liftedBans'] });
  assertStopped({ ...spec, liftedBans: ['gh api'] }, kitLine('v3', kit.url, 'liftedBans'), { repo });
});
