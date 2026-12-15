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

const moved = (place) => `the kit of the team on main is copied into ${TO}, and an edit does not copy it ${place}; nothing was written`;

test('an edit does not move a kit copied into a folder to another folder or to its own paths, and keeps one copied into the same folder', () => {
  const kit = intoKit();
  const { repo } = mergedTeam(intoSpec(kit));
  const before = [git(['rev-parse', 'main'], repo), readFileSync(join(repo, TEAM_RECORD), 'utf8')];

  for (const [into, place] of [[{ from: FROM, to: 'tools/loop/' }, 'into tools/loop/'], [undefined, 'to its own paths']]) {
    const run = buildOn(repo, intoSpec(kit, intoAt(into)));

    assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', `${moved(place)}\n`]);
    assert.deepEqual([git(['rev-parse', 'main'], repo), readFileSync(join(repo, TEAM_RECORD), 'utf8'), statusOf(repo), run.left], [...before, '', []]);
  }

  const same = buildOn(repo, intoSpec(kit));
  assert.equal(same.status, 0, same.stderr);
});
