import { ownersKit, ownersProject, ownersSetup } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { CLONE, git, removeTempFolders } from '../../support.mjs';
import { PINNED_TAG } from '../kit-check/support.mjs';
import { BRANCH, LOCK, assertNothingWritten, onBranch } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const OWNERS_KIT = 'https://github.com/Iskandarus/autopilot-kit.git';
const REFUSED = "the kit at v1 does not load this project's autopilot.config.json: roles.core.model is not a field";

let kit;
before(() => {
  kit = ownersKit();
});

const NAMED_V6 = [
  ['(a) --ref v6', undefined, ['--ref', 'v6']],
  ['(b) a spec kit.ref of v6', { source: OWNERS_KIT, ref: 'v6' }, []],
];

for (const [name, named, args] of NAMED_V6) {
  test(`TC-kit-pin-v14-06 an older tag of the owner's kit that loads the team's configuration is installed: ${name}`, async () => {
    const { repo } = ownersProject(kit, named);

    const result = await runSetup(repo, ownersSetup(kit).env, args);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(onBranch(repo, LOCK)).tag, 'v6');
    assert.equal(git(['log', '-1', '--format=%s', BRANCH], repo), 'Install the autopilot kit at v6 with its lock');
  });
}

test("TC-kit-pin-v14-06 an older tag of the owner's kit that refuses the team's configuration stops the setup with nothing written: (c) --ref v1", async () => {
  const project = ownersProject(kit);
  const fake = ownersSetup(kit);

  const result = await runSetup(project.repo, fake.env, ['--ref', 'v1']);

  assert.equal(result.status, 1, result.stdout);
  assert.ok(lines(result.stderr).at(-1).includes(REFUSED), result.stderr);
  assertNothingWritten(project, fake);
});

test('TC-kit-pin-v14-06 the contract of the kit says what an older tag named by the owner gets, and that a team is written for what its version holds', () => {
  const text = readFileSync(join(CLONE, 'references', 'kit-contract.md'), 'utf8').replace(/\r\n/g, '\n');
  const start = text.indexOf("\n## An older tag of the owner's kit\n");
  const section = text.slice(start + 1, text.indexOf('\n## ', start + 1));

  assert.notEqual(start, -1);
  assert.ok(section.includes(`older than ${PINNED_TAG}`), section);
  assert.ok(section.includes('v6 loads') && section.includes('is installed'), section);
  assert.ok(section.includes('v1 does not load') && section.includes('stops before any write'), section);
  assert.ok(section.includes('A team is written for what its version holds'), section);
  assert.equal(section.includes('Known limit:'), false, section);
  assert.equal(section.includes('may name a step the older kit does not have'), false, section);
});
