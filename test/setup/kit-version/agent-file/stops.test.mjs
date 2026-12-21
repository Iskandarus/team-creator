import { KIT_AGENT, OWNERS_KIT, agentKitTeams, buildAt, copyOf, recordAt, withKitRole } from './support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { git, removeTempFolders, specOf } from '../../../support.mjs';
import { statusOf } from '../../kit-check/named-kit.mjs';
import { assertNothingWritten, namedSetup } from '../../named-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';

after(removeTempFolders);

const SHIPS = `the kit at v16 of ${OWNERS_KIT} ships ${KIT_AGENT}`;

let made;

/** The stand-in whose v16 ships the kit's agent file, with the go-cli team and the one with the role autopilot-read-only built and merged on v15, made once. */
const teams = () => (made ??= agentKitTeams({ on15: { goCli: specOf('go-cli'), withRole: withKitRole() } }));

/** Commits the project's own agent file at the kit's path, with other bytes than the kit's, and pushes it; answers the new main. */
function ownAgentFile(repo) {
  const file = join(repo, KIT_AGENT);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, '---\nname: autopilot-read-only\ndescription: The project reads its logs\n---\n\nThe project wrote this agent.\n');
  git(['add', '--', KIT_AGENT], repo);
  git(['commit', '-q', '-m', 'Add an agent of the project'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return git(['rev-parse', 'main'], repo);
}

const SETUPS = {
  "(a) the team's record lists the role's agent file": { team: 'withRole', line: `${SHIPS}, which the team's record lists as the team's: an edit gives the role another name first, and nothing was written` },
  '(c) the project tracks its own file there with other bytes': { team: 'goCli', own: true, line: `${SHIPS}, which the project tracks as its own with other bytes: the owner renames or removes it first, and nothing was written` },
};

for (const [example, { team, own = false, line }] of Object.entries(SETUPS)) {
  test(`TC-kit-agent-file-04 a setup to v16 stops before any write when the team or the project holds the path of its agent file: ${example}`, async () => {
    const { kit, on15 } = teams();
    const project = copyOf(on15[team]);
    const main = own ? ownAgentFile(project.repo) : project.main;
    const record = recordAt(project.repo, 'main');
    const fake = namedSetup({ standIn: kit.url });

    const result = await runSetup(project.repo, fake.env, ['--ref', 'v16']);

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.ok(lines(result.stderr).at(-1).includes(line), result.stderr);
    assertNothingWritten({ ...project, main }, fake);
    assert.deepEqual(recordAt(project.repo, 'main'), record);
  });
}

test('TC-kit-agent-file-04 an edit that moves the team to v16 stops before any write when a role has the agent file it ships: (b) a spec kit.ref of v16', () => {
  const { kit, on15 } = teams();
  const project = copyOf(on15.withRole);

  const edited = buildAt(project.repo, { ...withKitRole(), kit: { source: OWNERS_KIT, ref: 'v16' } }, kit.url);

  assert.equal(edited.status, 1, edited.stdout + edited.stderr);
  assert.equal(edited.stdout, '');
  assert.equal(edited.stderr, `team spec: roles.autopilot-read-only has the agent file ${KIT_AGENT}, which the kit at v16 of ${OWNERS_KIT} ships as its own; give the role another name, and nothing was written.\n`);
  assert.deepEqual(git(['branch', '--format=%(refname:short)'], project.repo).split('\n'), ['main']);
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  assert.equal(statusOf(project.repo), '');
  assert.deepEqual(edited.pulls, []);
});
