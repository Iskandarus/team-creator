import { git, projectWithOrigin, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { UX_PROFILE } from '../../../build/render/files.mjs';
import { placeOf } from '../../../setup/kit-check/profile/project/places.mjs';
import { intoProfile, treeKit } from '../../setup/copied-into/support.mjs';
import { hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { describeProfile, lineOf } from '../../setup/kit-profile/support.mjs';
import { absentKit, buildOn, loopOf, loopSpec } from '../described-kit/support.mjs';
import { PROFILE } from './support.mjs';

after(removeTempFolders);

const LOOP_FILES = ['loop.sh', 'tasks.md'];
const INTO = { from: 'skill/loop/', to: 'docs/ux/' };

const copying = (kit, item) => loopOf(kit, { install: { way: 'copy', files: [...LOOP_FILES, item] } });
const stated = (folder) => (kit) => loopOf(kit, { state: [folder] });

const stateLine = 'kit profile: state[0] is a folder the team keeps its files in.';
const fileLine = 'kit profile: install.files[2] lies where the team keeps its own files.';
const intoLine = 'kit profile: install.into.to lies where the team keeps its own files.';

const REFUSED = [
  ...['docs/workflow/', 'docs/ux/', 'docs/', 'Docs/UX/', 'ux/'].map((folder) => [`a state folder ${folder}`, stated(folder), stateLine]),
  ...['docs/workflow/team.md', PROFILE, 'Docs/UX/Profile.md', 'docs/ux'].map((item) => [`a file copied onto ${item}`, (kit) => copying(kit, item), fileLine]),
  ['a folder copied into docs/ux/', (kit) => intoProfile(kit, { install: { files: [INTO.from], into: INTO }, capabilities: {} }), intoLine],
];

let built;

before(() => {
  built = projectWithOrigin();
});

for (const [name, profileOf, line] of REFUSED) {
  test(`TC-ux-profile-07 a kit profile that reaches the UX profile is refused as for a place of the team, with nothing written: ${name}`, () => {
    const kit = absentKit();
    const profile = profileOf(kit);

    const described = describeProfile(profile);
    assert.deepEqual([described.status, described.stdout, described.stderr, described.left], [1, lineOf({ ok: false, reason: line }), '', []]);

    const build = buildOn(built.repo, loopSpec({ source: kit.url, commit: kit.commit, profile }));
    assert.deepEqual([build.status, build.stdout, build.stderr], [1, '', `${line}\n`]);
    assert.deepEqual([statusOf(built.repo), hasCreatorFolder(built.repo), build.left], ['', false, []]);
    assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], built.repo).split('\n'), ['main']);
  });
}

test('TC-ux-profile-07 a kit file elsewhere under docs/ux/ is accepted, and the profile the build writes is a place of the build', () => {
  const kit = treeKit({ 'loop.sh': '#!/bin/sh\n', 'tasks.md': '- [ ] one\n', 'docs/ux/patterns.md': '# Patterns\n' });

  const described = describeProfile(copying(kit, 'docs/ux/patterns.md'));

  assert.equal(described.status, 0, `${described.stdout}${described.stderr}`);
  assert.equal(JSON.parse(described.stdout).ok, true);
  assert.equal(placeOf(UX_PROFILE), 'built');
});
