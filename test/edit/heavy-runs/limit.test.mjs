import { removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { heavySpec, limitedSpec } from '../../build/heavy-runs/support.mjs';
import { CONFIG, RECORD } from '../../build/kit-settings/support.mjs';
import { edited, mergeEdit } from '../kit-settings/support.mjs';
import { EDIT_BRANCH, mergedProject, shown } from '../support.mjs';

after(removeTempFolders);

test("TC-local-limit-02 an edit changes the limit in the configuration and the record alone, and an edit back to the kit's own gives the first configuration", () => {
  const { repo } = mergedProject(limitedSpec(5));
  const first = shown(repo, 'main', CONFIG);

  const raised = edited(repo, limitedSpec(15));
  assert.deepEqual(raised.changed, [RECORD, CONFIG]);
  assert.equal(JSON.parse(shown(repo, EDIT_BRANCH, CONFIG)).checks.localLimitMinutes, 15);
  mergeEdit(repo);

  edited(repo, limitedSpec(5));
  assert.deepEqual(shown(repo, EDIT_BRANCH, CONFIG), first);
  mergeEdit(repo);

  edited(repo, limitedSpec(15));
  mergeEdit(repo);
  edited(repo, heavySpec({ checks: { runOn: 'local' } }));
  const config = JSON.parse(shown(repo, EDIT_BRANCH, CONFIG));
  assert.deepEqual(['remote' in config, 'localLimitMinutes' in config.checks, 'runOn' in config.checks], [false, false, false]);
});
