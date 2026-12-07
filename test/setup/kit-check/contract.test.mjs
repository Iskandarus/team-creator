import { answerOf, contractRows, fakeKit, runCheck } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CLONE, git, removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const MANIFEST = 'autopilot-kit.json';
const PINNED_MANIFEST = readFileSync(join(CLONE, '.kit', MANIFEST), 'utf8');
const LINE_CONSTANTS = { 'the line of the seed': 'SEED_OWNER', 'the line of the device levels': 'SEED_LEVELS' };

const isFileRow = (item) => !item.includes(': ');

/** The texts of which a file that relies on `item` holds at least one. */
function mentions(item) {
  const [path, detail] = item.split(': ');
  if (!detail) {
    if (path === MANIFEST) return ['readTag', 'runKit'];
    const skill = path.match(/^\.claude\/skills\/([^/]+)\/SKILL\.md$/);
    return skill ? [`\`${skill[1]}\``, `/${skill[1]}`] : [path.replace(/\/$/, '')];
  }
  const [kind, name] = detail.split(' ');
  if (kind === 'step') return [`skill.mjs ${name}`, `\`${name}\``];
  if (kind === 'export') return [name];
  if (kind === 'command') return [`kit.mjs ${name}`];
  return [LINE_CONSTANTS[detail]];
}

function oneLineFiles(items) {
  const files = { [MANIFEST]: PINNED_MANIFEST };
  for (const path of items.filter((item) => item !== MANIFEST)) {
    if (path.endsWith('/')) files[`kit/${path}commit-msg`] = 'x\n';
    else files[`kit/${path}`] = path.endsWith('.mjs') ? 'export {};\n' : 'x\n';
  }
  return files;
}

test('TC-kit-fitness-check-02 the contract document lists every item the check asks for, in its order, each with the files that rely on it', () => {
  const rows = contractRows();
  const items = rows.map((row) => row.item);
  const fileRows = items.filter(isFileRow);
  assert.equal(items[0], MANIFEST);
  assert.equal(new Set(items).size, items.length);

  const bare = fakeKit('v1', { files: { [MANIFEST]: JSON.stringify({ root: 'kit/', files: ['scripts/other.mjs'] }), 'kit/scripts/other.mjs': 'export {};\n' } });
  const noFiles = runCheck(['--from', bare.url, '--ref', 'v1']);
  const stubs = fakeKit('v1', { files: oneLineFiles(fileRows) });
  const noContent = runCheck(['--from', stubs.url, '--ref', 'v1']);

  assert.equal(noFiles.status, 1, noFiles.stdout + noFiles.stderr);
  assert.equal(noContent.status, 1, noContent.stdout + noContent.stderr);
  assert.deepEqual(noFiles.left, []);
  assert.deepEqual(noContent.left, []);
  const missingFiles = answerOf(noFiles).missing;
  const missingContent = answerOf(noContent).missing;
  assert.deepEqual(missingFiles, fileRows.filter((item) => item !== MANIFEST));
  assert.deepEqual(missingContent, items.filter((item) => !isFileRow(item)));
  assert.deepEqual(items.filter((item) => item === MANIFEST || missingFiles.includes(item) || missingContent.includes(item)), items);

  const known = new Set(git(['ls-files'], CLONE).split('\n'));
  for (const { item, relying } of rows) {
    assert.ok(relying.length > 0, `${item} names no file that relies on it`);
    for (const file of relying) {
      assert.ok(known.has(file), `${file}, which relies on ${item}, is not in git`);
      const text = readFileSync(join(CLONE, file), 'utf8');
      assert.ok(mentions(item).some((mention) => text.includes(mention)), `${file} names none of ${mentions(item).join(', ')} for ${item}`);
    }
  }

  const templates = git(['ls-files', 'templates/'], CLONE).split('\n').filter(Boolean);
  for (const file of templates) {
    for (const [, step] of readFileSync(join(CLONE, file), 'utf8').matchAll(/skill\.mjs ([a-z][a-z-]*)/g)) {
      assert.ok(items.includes(`scripts/autopilot/skill.mjs: step ${step}`), `${file} names the step ${step}, which has no row`);
    }
  }
});
