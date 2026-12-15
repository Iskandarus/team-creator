import { CHECKS, configSpec, noKit } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

/** The files of the team on the loop kit whose configuration `file` changes, rendered with no kit fetched. */
function rendered(file) {
  const spec = validSpec(configSpec(noKit(), file));
  return teamFiles(spec, { profile: spec.kit.profile, seed: () => assert.fail('no starting text is read') });
}

test('TC-kit-config-file-01 the configuration of the kit is written from the answers alone, in TOML and in JSON', () => {
  const toml = rendered();
  const json = rendered({ path: 'loop/config.json', format: 'json' });

  assert.equal(toml.get('loop/config.toml'), `name = "csvtidy"\n\n[limits]\nlines = 350\n\n[verify]\ncommands = [${CHECKS.map((line) => `"${line}"`).join(', ')}]\n`);
  assert.equal(json.get('loop/config.json'), `${JSON.stringify({ name: 'csvtidy', limits: { lines: 350 }, verify: { commands: CHECKS } }, null, 2)}\n`);
  assert.deepEqual([toml.has('autopilot.config.json'), json.has('autopilot.config.json'), json.has('loop/config.toml')], [false, false, false]);
});
