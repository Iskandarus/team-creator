import { git, lines, mergedProject, runSetup, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders, tempFolder } from '../../support.mjs';
import { forkKit, unfitKit } from '../kit-check/named-kit.mjs';
import { fakeKit } from '../kit-check/support.mjs';
import { BRANCH, LOCK, addMovedCommit, assertNothingWritten, forkSpec, moveTagAfterFetch, nameKitInSpecCopy, namedSetup } from './support.mjs';

after(removeTempFolders);

const UNFIT_ITEMS = ['scripts/autopilot/skill.mjs: step test-take', 'scripts/autopilot/relay.mjs'];

const NAMED_BY = [
  ['the spec', (repo, kit) => {
    nameKitInSpecCopy(repo, { source: kit.url, ref: 'v1' });
    return [];
  }],
  ['--from', (repo, kit) => ['--from', kit.url, '--ref', 'v1']],
];

for (const [name, nameKit] of NAMED_BY) {
  test(`TC-named-kit-setup-02 an unfit kit stops the setup before any write and none of its code runs: named by ${name}`, async () => {
    const marker = join(tempFolder('named-kit-marker-'), 'marker');
    const kit = unfitKit(marker);
    const project = mergedProject(specOf('go-cli'));
    const fake = namedSetup();

    const result = await runSetup(project.repo, fake.env, nameKit(project.repo, kit));

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, `the kit at v1 of ${kit.url} is not fit to build a team, and nothing was written; it lacks:\n${UNFIT_ITEMS.map((item) => `- ${item}\n`).join('')}`);
    assert.equal(existsSync(marker), false);
    assertNothingWritten(project, fake);
  });
}

test('TC-named-kit-setup-03 a foreign source with no version tag and no --ref stops asking for --ref, and no owner kit is fetched', async () => {
  const kit = fakeKit('release-1');
  const project = mergedProject(specOf('go-cli'));
  const trace = join(tempFolder('named-kit-trace-'), 'git.trace');
  const fake = namedSetup({}, { GIT_TRACE: trace });

  const result = await runSetup(project.repo, fake.env, ['--from', kit.url]);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, `the kit source ${kit.url} has no tag of the form v<n>; name the tag with --ref <tag>\n`);
  assertNothingWritten(project, fake);
  const traced = readFileSync(trace, 'utf8');
  assert.match(traced, /ls-remote --tags/);
  assert.equal(traced.includes('Iskandarus/autopilot-kit'), false);
  assert.equal(traced.includes('no-such-kit'), false);
});

test('TC-named-kit-setup-05 a tag that moves after its check stops the setup with nothing written and none of the new code run', async () => {
  const marker = join(tempFolder('named-kit-marker-'), 'marker');
  const kit = forkKit();
  const moved = addMovedCommit(kit, marker);
  const project = mergedProject(forkSpec(kit));
  const fake = namedSetup({}, moveTagAfterFetch(kit, moved));

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(lines(result.stderr).at(-1), `the kit at v3 of ${kit.url} moved after its check (checked ${kit.commit}, now ${moved}), and nothing was written`);
  assert.equal(existsSync(marker), false);
  assert.equal(git(['branch', '--list', BRANCH], project.repo), '');
  assert.equal(git(['log', '--all', '--format=%H', '--', LOCK], project.repo), '');
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
});
