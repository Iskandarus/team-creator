import { git, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { mergedTeam } from '../../../build/described-kit/support.mjs';
import { bytesAt } from '../../copied-kit/support.mjs';
import { BRANCH, namedSetup } from '../../named-kit/support.mjs';
import { runSetup } from '../../support.mjs';
import { RUNS, TEXTS, TO, intoSpec, treeKit } from '../support.mjs';

after(removeTempFolders);

const TEXT = 'beside a device name\n';

describe('names beside a device name of Windows', { concurrency: 3 }, () => {
  for (const name of ['console.md', 'con x.txt', 'nulx.txt', 'conin$x', 'xconout$', 'clock$']) {
    test(`TC-windows-device-names-04 a name that only starts with or holds a device name of Windows in a kit copied into .claude/skills/loop/ is copied and committed: "${name}"`, async () => {
      const kit = treeKit({ ...TEXTS, [`skill/loop/${name}`]: TEXT }, [RUNS]);
      const { repo } = mergedTeam(intoSpec(kit));
      const path = `${TO}${name}`;

      const run = await runSetup(repo, namedSetup().env);

      assert.equal(run.status, 0, run.stdout + run.stderr);
      assert.equal(git(['ls-tree', '--name-only', BRANCH, '--', path], repo), path);
      assert.equal(String(bytesAt(repo, BRANCH, path)), TEXT);
    });
  }
});
