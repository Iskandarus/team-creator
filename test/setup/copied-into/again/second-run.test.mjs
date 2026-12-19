import { mergeKit, setUpTeam } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { branchesOf, commonDir, git, removeTempFolders } from '../../../support.mjs';
import { TITLES, bytesAt } from '../../copied-kit/support.mjs';
import { statusOf } from '../../kit-check/named-kit.mjs';
import { BRANCH, namedSetup } from '../../named-kit/support.mjs';
import { ghCalls, lines, runSetup } from '../../support.mjs';
import { TO } from '../support.mjs';

after(removeTempFolders);

const TASKS = `${TO}tasks.md`;
const FILED = `- [ ] one\n${TITLES.map((title) => `- [ ] ${title}\n`).join('')}`;
const OPEN = "The kit's pull request is open: https://github.com/example/csvtidy/pull/1";
const ON_MAIN = 'The kit is on main already: autopilot-kit.lock.json is committed there.';
const WRITES = ['pr create', 'issue create', 'project'];

const recordFile = (repo) => join(commonDir(repo), 'autopilot', 'creator', 'setup-result.json');

const stateOf = ({ repo, origin }) => ({ refs: git(['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads'], repo), origin: git(['--git-dir', origin, 'for-each-ref', '--format=%(refname) %(objectname)'], repo) });

/** Merges the kit's pull request and removes the setup record. */
function mergeAndForget(team) {
  mergeKit(team);
  rmSync(recordFile(team.repo));
}

const CASES = [
  ['its pull request open', () => {}, { line: OPEN, branches: [BRANCH, 'main'], recorded: true }],
  ['its pull request squash-merged', mergeKit, { line: ON_MAIN, branches: ['main'], recorded: true, filed: true }],
  ['its pull request squash-merged and the record of the setup gone', mergeAndForget, { line: ON_MAIN, branches: ['main'], recorded: false, filed: true }],
];

for (const [name, before, { line, branches, recorded, filed = false }] of CASES) {
  test(`TC-copied-into-again-03 a second run of the setup fetches, writes and files nothing for a copied kit with ${name}`, async () => {
    const team = await setUpTeam();
    const { repo, kit } = team;
    before(team);
    rmSync(kit.bare, { recursive: true });
    const held = stateOf(team);
    const record = recorded ? readFileSync(recordFile(repo), 'utf8') : null;
    const fake = namedSetup();

    const run = await runSetup(repo, fake.env);

    assert.equal(run.status, 0, run.stderr);
    assert.ok(lines(run.stdout).includes(line), run.stdout);
    assert.deepEqual(stateOf(team), held);
    assert.deepEqual(branchesOf(repo), branches);
    if (recorded) assert.equal(readFileSync(recordFile(repo), 'utf8'), record);
    assert.equal(statusOf(repo), '');
    assert.deepEqual(ghCalls(fake.log).filter((call) => WRITES.some((start) => call.startsWith(start))), []);
    assert.deepEqual(fake.left(), []);
    if (filed) assert.equal(String(bytesAt(repo, 'main', TASKS)), FILED);
  });
}
