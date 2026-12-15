import { fakeKit, markModules } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { checkTag } from '../../../setup/kit-tag.mjs';
import { git, removeTempFolders, tempFolder } from '../../support.mjs';
import { LOADER } from './named-kit.mjs';

after(removeTempFolders);

test('the loader of a tag is not run for a kit without the configuration of the default one, and the snapshot of the checked commit is still kept', () => {
  const marker = join(tempFolder('kit-tag-marker-'), 'marker');
  const kit = fakeKit('v3', { change: (tree) => markModules(tree, LOADER, marker) });

  const { commit, snapshot, remove } = checkTag(kit.url, 'v3', null, kit.commit);

  assert.equal(commit, kit.commit);
  assert.equal(git(['rev-parse', 'refs/tags/v3^{commit}'], snapshot), kit.commit);
  assert.equal(existsSync(marker), false);
  remove();
  assert.equal(existsSync(snapshot), false);
  assert.throws(() => checkTag(kit.url, 'v3', {}, kit.commit), /does not load this project's autopilot\.config\.json/);
  assert.equal(existsSync(marker), true);
});
