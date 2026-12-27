import { projectWithOrigin, proposeOnBranchOf, removeTempFolders, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { configOf } from '../../build/render/config.mjs';
import { validSpec } from '../../build/spec/validate.mjs';

after(removeTempFolders);

const CONFIG = 'autopilot.config.json';

test('a tier written by hand on a kit that does not read one shows as a form check that did not run', () => {
  const { repo } = projectWithOrigin();
  const { raw } = configOf(validSpec(specOf('go-cli')));
  const { model, ...core } = raw.roles.core;
  writeFileSync(join(repo, CONFIG), `${JSON.stringify({ ...raw, roles: { ...raw.roles, core: { ...core, tier: 'strong' } } }, null, 2)}\n`);

  const { result } = proposeOnBranchOf(repo, { branch: 'creator/form-case', paths: [CONFIG] });

  assert.equal(result.form, 'it did not run: autopilot.config.json: roles.core.tier is not a field.');
});
