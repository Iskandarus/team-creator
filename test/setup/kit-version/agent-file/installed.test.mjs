import { KIT_AGENT, KIT_HELPER, LOCK, agentKitTeams, agentsChanged, assertKitAgentInstalled, copyOf, ignoredOnBranch, kitCommitOf, recordAt, shippedBytes } from './support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { git, removeTempFolders, specOf } from '../../../support.mjs';
import { shown } from '../../../edit/support.mjs';
import { ownersHook } from '../../flagged/support.mjs';
import { refuseCommit } from '../../kit-pin/support.mjs';
import { BRANCH, namedSetup, onBranch } from '../../named-kit/support.mjs';
import { runSetup } from '../../support.mjs';

after(removeTempFolders);

const made = new Map();

/** The stand-in whose v16 ships `path`, with the go-cli team built on v15 and on v16, made once. */
function teamsShipping(path) {
  if (!made.has(path)) made.set(path, agentKitTeams({ on15: { goCli: specOf('go-cli') }, on16: true, agents: [path] }));
  return made.get(path);
}

for (const path of [KIT_AGENT, KIT_HELPER]) {
  test(`TC-kit-agent-file-01 the setup installs the version that ships an agent file by that version's own installer: ${path}`, async () => {
    const { kit, on16 } = teamsShipping(path);
    const project = copyOf(on16);
    const fake = namedSetup({ standIn: kit.url });

    const result = await runSetup(project.repo, fake.env);

    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(on16.built.kit.tag, 'v16');
    assert.equal(on16.built.written.includes(path), false);
    assert.equal(on16.built.kept.includes(path), false);
    assert.equal(on16.body.includes(path), false, on16.body);
    assertKitAgentInstalled(project.repo, kit, path);
    assert.equal(JSON.parse(onBranch(project.repo, LOCK)).commit, recordAt(project.repo, 'main').kit.commit);
    assert.equal(ignoredOnBranch(project.repo, path), 1);
    assert.deepEqual(agentsChanged(project.repo), [path]);
  });
}

/** Commits the agent file of the stand-in's v16 with its bytes into the project of `project`, and pushes it. */
function trackKitAgent(project, kit) {
  const file = join(project.repo, KIT_AGENT);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, shippedBytes(kit, KIT_AGENT));
  git(['add', '--', KIT_AGENT], project.repo);
  git(['commit', '-q', '-m', 'Keep the agent of the kit'], project.repo);
  git(['push', '-q', 'origin', 'main'], project.repo);
}

test('TC-kit-agent-file-02 the setup installs v16 with its agent file on another path: (a) a run again after an undo at the kit commit', async () => {
  const { kit, on16 } = teamsShipping(KIT_AGENT);
  const project = copyOf(on16);
  const fake = namedSetup({ standIn: kit.url });
  refuseCommit(project.repo, 'Install the autopilot kit');

  const first = await runSetup(project.repo, fake.env);
  assert.equal(first.status, 1, first.stdout + first.stderr);
  assert.equal(git(['branch', '--list', BRANCH], project.repo), '');
  assert.deepEqual(fake.model().pulls ?? [], []);
  ownersHook(project.repo, 'commit-msg', 'exit 0');
  const second = await runSetup(project.repo, fake.env);

  assert.equal(second.status, 0, second.stdout + second.stderr);
  assertKitAgentInstalled(project.repo, kit, KIT_AGENT);
});

test('TC-kit-agent-file-02 the setup installs v16 with its agent file on another path: (b) a team built on v15 set up with --ref v16', async () => {
  const { kit, on15 } = teamsShipping(KIT_AGENT);
  const project = copyOf(on15.goCli);
  const fake = namedSetup({ standIn: kit.url });

  const result = await runSetup(project.repo, fake.env, ['--ref', 'v16']);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assertKitAgentInstalled(project.repo, kit, KIT_AGENT);
});

test("TC-kit-agent-file-02 the setup installs v16 with its agent file on another path: (c) the project tracks the kit's agent file with the kit's bytes and no lock", async () => {
  const { kit, on16 } = teamsShipping(KIT_AGENT);
  const project = copyOf(on16);
  trackKitAgent(project, kit);
  const fake = namedSetup({ standIn: kit.url });

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assertKitAgentInstalled(project.repo, kit, KIT_AGENT);
  assert.deepEqual(shown(project.repo, `${kitCommitOf(project.repo)}^`, KIT_AGENT), shippedBytes(kit, KIT_AGENT));
  assert.deepEqual(agentsChanged(project.repo), []);
});
