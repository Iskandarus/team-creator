import { OWNERS_KIT, PINNED_TAG, buildAt, describedTree, pinnedTree, proposeAt, versionDescription, versionedKit } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { git, projectWithOrigin, removeTempFolders, sectionOf, specOf } from '../../support.mjs';
import { SKILL, hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { swap } from '../../setup/kit-check/support.mjs';

after(removeTempFolders);

const HOST_STEP = "  'host-session': async () => ({ ok: true }),\n";
const withoutHostStep = (tree) => tree.edit(SKILL, (text) => swap(text, HOST_STEP, ''));

const made = new Map();

/** The stand-in whose v15 is `tree`, its modules marked, made once for both ways of reaching it. */
function kitOf(name, tree) {
  if (!made.has(name)) made.set(name, versionedKit({ [PINNED_TAG]: pinnedTree, v15: tree }, { marked: ['v15'] }));
  return made.get(name);
}

/** The owner's kit reached with no kit in the spec, or the same source as a fork named at v15. */
const WAYS = {
  "the owner's kit": (kit) => ({ spec: specOf('go-cli'), standIn: kit.url, source: OWNERS_KIT }),
  'a fork': (kit) => ({ spec: { ...specOf('go-cli'), kit: { source: kit.url, ref: 'v15' } }, standIn: undefined, source: kit.url }),
};

const UNFIT = {
  'the step host-session taken out': [
    () => kitOf('unheld', (tree) => {
      describedTree(versionDescription())(tree);
      withoutHostStep(tree);
    }),
    (source) => `the kit at v15 of ${source} is not as its own description says, and nothing was written; it does not hold:\n- beyond[0]: scripts/autopilot/skill.mjs: step host-session\n`,
  ],
  'broken JSON': [
    () => kitOf('broken', describedTree('{ "install": ')),
    (source) => `the kit at v15 of ${source} cannot be read by its own description, and nothing was written: kit description: the file is not valid JSON.\n`,
  ],
};

for (const [example, [kitMade, lineOf]] of Object.entries(UNFIT)) {
  for (const [way, reach] of Object.entries(WAYS)) {
    test(`TC-kit-describes-itself-04 a kit whose description does not match it is refused with nothing written: ${example}, on ${way}`, () => {
      const kit = kitMade();
      const { spec, standIn, source } = reach(kit);
      const { repo } = projectWithOrigin();

      const built = buildAt(repo, spec, standIn);

      assert.equal(built.status, 1, built.stdout + built.stderr);
      assert.equal(built.stdout, '');
      assert.equal(built.stderr, lineOf(source));
      assert.equal(statusOf(repo), '');
      assert.equal(git(['branch', '--format=%(refname:short)'], repo), 'main');
      assert.equal(hasCreatorFolder(repo), false);
      assert.equal(kit.ran(), false);
      assert.deepEqual(built.left, []);
    });
  }
}

const unknownParts = () => kitOf('unknown', describedTree({ telemetry: true, ...versionDescription((own) => { own.capabilities.dreams = { files: ['scripts/autopilot/config/load.mjs'] }; }) }));

for (const [way, reach] of Object.entries(WAYS)) {
  test(`TC-kit-describes-itself-04 what the creator does not know in a description is left out and named in the pull request, on ${way}`, () => {
    const kit = unknownParts();
    const { spec, standIn } = reach(kit);
    const { repo } = projectWithOrigin();

    const built = buildAt(repo, spec, standIn);
    const proposed = proposeAt(repo, standIn);

    assert.equal(built.status, 0, built.stderr);
    assert.deepEqual(JSON.parse(built.stdout).kitLeftOut, ['telemetry', 'capabilities.dreams']);
    assert.equal(proposed.status, 0, proposed.stderr);
    assert.ok(sectionOf(proposed.pulls[0].body, 'The kit').split('\n').includes('- Left out, since this creator does not know it: `telemetry`, `capabilities.dreams`.'), proposed.pulls[0].body);
    assert.equal(kit.ran(), false);
  });
}
