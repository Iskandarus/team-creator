import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { after, test } from 'node:test';
import { commitFiles, goProject, mergedTeam } from '../../../build/described-kit/support.mjs';
import { branchesOf, git, removeTempFolders } from '../../../support.mjs';
import { statusOf } from '../../kit-check/named-kit.mjs';
import { LOCK, namedSetup } from '../../named-kit/support.mjs';
import { ghCalls, lines, runSetup } from '../../support.mjs';
import { COPIED, FROM, TEXTS, TO, intoKit, intoSpec } from '../support.mjs';

after(removeTempFolders);

const MARK = `${TO}SKILL.md`;
const PRESENT = `The kit is in the project already (${MARK}): the setup installs nothing of it, and the owner updates it by the kit's own way.`;
const ON_DISK = Object.fromEntries(COPIED.map((path) => [path, TEXTS[`${FROM}${path.slice(TO.length)}`]]));

const CASES = [
  ['its source there', () => {}],
  ['its source gone', ({ bare }) => rmSync(bare, { recursive: true })],
];

for (const [name, before] of CASES) {
  test(`TC-copied-into-again-04 the setup installs nothing of a copied kit whose mark main holds at its project path before the build, with ${name}`, async () => {
    const kit = intoKit();
    const project = goProject();
    commitFiles(project.repo, ON_DISK, 'Put the loop in place');
    const { repo, main } = mergedTeam(intoSpec(kit, { marks: [MARK] }), project);
    before(kit);
    const fake = namedSetup();

    const run = await runSetup(repo, fake.env);

    assert.equal(run.status, 0, run.stderr);
    assert.ok(lines(run.stdout).includes(PRESENT), run.stdout);
    assert.deepEqual([branchesOf(repo), git(['rev-parse', 'main'], repo), statusOf(repo)], [['main'], main, '']);
    assert.equal(git(['ls-files', '--', LOCK], repo), '');
    assert.deepEqual(ghCalls(fake.log).filter((call) => call.startsWith('pr create')), []);
    assert.deepEqual(fake.left(), []);
  });
}
