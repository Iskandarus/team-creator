import { TEAM_RECORD, git } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { buildOn, mergedTeam } from '../../build/described-kit/support.mjs';
import { FROM, TO, intoAt, intoKit, intoSpec } from '../../setup/copied-into/support.mjs';
import { statusOf } from '../../setup/kit-check/named-kit.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const BACK = `the owner puts install.into back to {"from":"${FROM}","to":"${TO}"} in the profile and runs the edit again`;
const EXAMPLES = [
  [{ from: FROM, to: 'tools/loop/' }, `the kit of the team on main is copied into ${TO}, and an edit does not copy it into tools/loop/; nothing was written; ${BACK}`],
  [undefined, `the kit of the team on main is copied into ${TO}, and an edit does not copy it to its own paths; nothing was written; ${BACK}`],
  [{ from: 'skill/', to: TO }, `the kit of the team on main is copied from ${FROM} into ${TO}, and an edit does not copy it from skill/; nothing was written; ${BACK}`],
];

test('TC-copy-into-folder-07 an edit that changes install.into stops before any write, and one that keeps it passes', () => {
  const kit = intoKit();
  const { repo } = mergedTeam(intoSpec(kit));
  const before = [git(['rev-parse', 'main'], repo), readFileSync(join(repo, TEAM_RECORD), 'utf8')];

  for (const [into, line] of EXAMPLES) {
    const run = buildOn(repo, intoSpec(kit, intoAt(into)));

    assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', `${line}\n`]);
    assert.deepEqual([git(['rev-parse', 'main'], repo), readFileSync(join(repo, TEAM_RECORD), 'utf8'), statusOf(repo), run.left], [...before, '', []]);
  }

  const same = buildOn(repo, intoSpec(kit));
  assert.equal(same.status, 0, same.stderr);
});
