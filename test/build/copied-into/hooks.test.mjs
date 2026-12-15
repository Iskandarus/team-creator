import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withHooksFolder } from '../../../build/spec/project/hooks-folder.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { intoProfile } from '../../setup/copied-into/support.mjs';

const KIT = { url: 'https://example.com/kit.git', commit: 'a'.repeat(40) };

test('the hooks folder goes to the role of scripts/ on a kit whose hooks are copied into it', () => {
  const raw = { roles: { ops: { folders: ['scripts/'] } } };
  const hooksAt = (to) => validProfile(intoProfile(KIT, { install: { into: { from: 'skill/loop/', to } }, capabilities: { commitHooks: { files: ['skill/loop/'] } } }));

  assert.equal(withHooksFolder(raw, hooksAt('.githooks/')).role, 'ops');
  assert.deepEqual(withHooksFolder(raw, hooksAt('tools/loop/')), { spec: raw, role: null });
});
