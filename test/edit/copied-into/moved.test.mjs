import { EDIT_BRANCH, TEAM_RECORD, branches, git } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { buildOn, mergedTeam } from '../../build/described-kit/support.mjs';
import { kitOnMain } from '../../setup/copied-into/again/support.mjs';
import { COPIED, FROM, RUNS, TO, intoAt, intoKit, intoSpec } from '../../setup/copied-into/support.mjs';
import { statusOf } from '../../setup/kit-check/named-kit.mjs';
import { LOCK } from '../../setup/named-kit/support.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const BACK = 'the owner puts install.into back to {"from":"skill/loop/","to":".claude/skills/loop/"} in the profile and runs the edit again';
const MOVED = { from: FROM, to: 'tools/loop/' };
const MOVED_LINE = `the kit of the team on main is copied into .claude/skills/loop/, and an edit does not copy it into tools/loop/; nothing was written; ${BACK}`;
const EXAMPLES = [
  ['another folder of the project', MOVED, MOVED_LINE],
  ['no folder', undefined, `the kit of the team on main is copied into .claude/skills/loop/, and an edit does not copy it to its own paths; nothing was written; ${BACK}`],
  ['another folder of the kit', { from: 'skill/', to: TO }, `the kit of the team on main is copied from skill/loop/ into .claude/skills/loop/, and an edit does not copy it from skill/; nothing was written; ${BACK}`],
  ['the folder in another letter case', { from: FROM, to: '.claude/skills/Loop/' }, `the kit of the team on main is copied into .claude/skills/loop/, and an edit does not copy it into .claude/skills/Loop/; nothing was written; ${BACK}`],
];
const OWN_PATHS = {
  install: { into: undefined },
  capabilities: {
    start: { commands: [{ run: `bash ${RUNS}`, held: RUNS }] },
    formCheck: { commands: [{ run: `bash ${FROM}check.sh`, held: `${FROM}check.sh` }] },
  },
};
const OWN_PATHS_LINE = 'the kit of the team on main is copied to its own paths, and an edit does not copy it into .claude/skills/loop/; nothing was written; the owner takes install.into out of the profile and runs the edit again';

const stateOf = (repo, paths) => ({ main: git(['rev-parse', 'main'], repo), status: statusOf(repo), branches: branches(repo), files: paths.map((path) => readFileSync(join(repo, path), 'base64')) });

/** Asserts that the build of the edit `spec` on `repo` stops with `line` alone and leaves main, the files at `paths`, the branches and the temp folder as they were. */
function assertRefused(repo, spec, line, paths = [TEAM_RECORD]) {
  const before = stateOf(repo, paths);

  const run = buildOn(repo, spec);

  assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', `${line}\n`]);
  assert.deepEqual(stateOf(repo, paths), before);
  assert.equal(before.branches.includes(EDIT_BRANCH), false);
  assert.deepEqual(run.left, []);
}

test('TC-copied-into-again-02 an edit that changes install.into stops before any write and says how the owner puts the recorded one back', async (t) => {
  const kit = intoKit();
  const { repo } = mergedTeam(intoSpec(kit));

  for (const [name, into, line] of EXAMPLES) await t.test(name, () => assertRefused(repo, intoSpec(kit, intoAt(into)), line));
});

test('TC-copied-into-again-02 an edit that copies a kit kept at its own paths into a folder stops and says to take install.into out', () => {
  const kit = intoKit();
  const { repo } = mergedTeam(intoSpec(kit, OWN_PATHS));

  assertRefused(repo, intoSpec(kit), OWN_PATHS_LINE);
});

test('TC-copied-into-again-02 with the kit on main the stop leaves the copied files and the lock, and the recorded install.into builds', async () => {
  const { repo, kit } = await kitOnMain();

  assertRefused(repo, intoSpec(kit, intoAt(MOVED)), MOVED_LINE, [TEAM_RECORD, LOCK, ...COPIED]);

  const same = buildOn(repo, intoSpec(kit));
  assert.equal(same.status, 0, same.stderr);
});
