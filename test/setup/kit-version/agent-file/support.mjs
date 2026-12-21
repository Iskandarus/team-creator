// The owner's kit as a stand-in whose v16 ships an agent file of its own, the teams of the go-cli spec built on its v15 and v16, and the checks of the kit commit that holds that file.

import { addVersion, copyOf, describedTree, teamOn, versionDescription } from '../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, specOf } from '../../../support.mjs';
import { PINNED_TAG, pinnedTree, versionedKit } from '../../../build/kit-version/support.mjs';
import { KIT_AGENT, agentsTree } from '../../../build/kit-version/kit-agents.mjs';
import { TEAM_RECORD, recordAt, sha256, shown } from '../../../edit/support.mjs';
import { seedAt } from '../../kit-check/named-kit.mjs';
import { BRANCH, LOCK, onBranch } from '../../named-kit/support.mjs';

export { OWNERS_KIT, buildAt, mergeBranch } from '../support.mjs';
export { EXTRA_WRITES, KIT_AGENT, KIT_HELPER, agentText, agentsTree } from '../../../build/kit-version/kit-agents.mjs';
export { BRANCH, LOCK, TEAM_RECORD, copyOf, recordAt };

export const KIT_COMMIT = 'Install the autopilot kit at v16 with its lock';

const ROLE = { folders: ['tools/'], title: 'tools engineer', description: 'Works in tools/', duties: 'the tools', reason: 'the tools change apart from the command' };

/** The go-cli spec with the role autopilot-read-only, whose agent file v16 ships. */
export const withKitRole = (base = specOf('go-cli')) => ({ ...base, roles: { ...base.roles, 'autopilot-read-only': ROLE } });

/** The stand-in with the pinned tag and v15, the teams of `on15` (name to spec) built and merged on v15, then v16 shipping `agents`, and with `on16` the go-cli team built and merged on v16: `{kit, on15, on16}`. */
export function agentKitTeams({ on15 = {}, on16 = false, agents = [KIT_AGENT] } = {}) {
  const kit = versionedKit({ [PINNED_TAG]: pinnedTree, v15: describedTree(versionDescription()) });
  const teams = Object.fromEntries(Object.entries(on15).map(([name, spec]) => [name, teamOn(kit, spec)]));
  addVersion(kit, 'v16', agentsTree(agents));
  return { kit, on15: teams, on16: on16 ? teamOn(kit) : null };
}

/** The bytes the stand-in `kit` ships at `path` at v16. */
export const shippedBytes = (kit, path) => seedAt(kit.bare, 'v16', path);

/** The commit of the setup branch of `repo` whose subject is the kit commit's. */
export function kitCommitOf(repo) {
  const found = git(['log', '--format=%H %s', BRANCH], repo).split('\n').find((line) => line.slice(41) === KIT_COMMIT);
  assert.ok(found, `no commit "${KIT_COMMIT}" on ${BRANCH}`);
  return found.slice(0, 40);
}

/** Asserts that the kit commit of `repo` holds the agent file `path` as v16 of `kit` ships it, that the lock there names v16, its commit and the file with its hash, and that the creator's record on main and on the branch has no key for it. */
export function assertKitAgentInstalled(repo, kit, path) {
  const bytes = shippedBytes(kit, path);
  assert.deepEqual(shown(repo, kitCommitOf(repo), path), bytes);
  const lock = JSON.parse(onBranch(repo, LOCK));
  assert.deepEqual([lock.tag, lock.commit], ['v16', kit.commits.v16]);
  assert.equal(lock.files[path], sha256(bytes));
  for (const ref of ['main', BRANCH]) assert.equal(Object.hasOwn(recordAt(repo, ref).files, path), false, `${TEAM_RECORD} on ${ref}`);
}

/** The exit code of git check-ignore of `path` on the setup branch of `repo`, which is switched to for the call and back to main after it. */
export function ignoredOnBranch(repo, path) {
  git(['switch', '-q', BRANCH], repo);
  try {
    return spawnSync('git', ['check-ignore', '-q', '--', path], { cwd: repo }).status;
  } finally {
    git(['switch', '-q', 'main'], repo);
  }
}

/** Every file git tracks on the HEAD of `repo`, with its bytes, as text to compare. */
export const trackedBytes = (repo) => Object.fromEntries(git(['ls-files', '-z'], repo).split('\0').filter(Boolean).map((path) => [path, readFileSync(join(repo, path), 'latin1')]));

/** The paths under .claude/agents/ that differ between main and the setup branch of `repo`. */
export const agentsChanged = (repo) => git(['diff', '--name-only', 'main', BRANCH, '--', '.claude/agents/'], repo).split('\n').filter(Boolean);
