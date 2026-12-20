import { DESCRIPTION, TAG, describeAt } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CAPABILITIES, FIELDS, OWN_FIELDS } from '../../../setup/kit-check/profile/capabilities.mjs';
import { DESCRIPTION_FIELDS } from '../../../setup/kit-check/profile/carried/known.mjs';
import { KINDS, SETTING_FIELDS } from '../../../setup/kit-check/profile/carried/settings.mjs';
import { CLONE, removeTempFolders, sectionOf } from '../../support.mjs';
import { answerOf, fakeKit } from '../kit-check/support.mjs';

after(removeTempFolders);

const PAGE = readFileSync(join(CLONE, 'references', 'setup', 'kit-description.md'), 'utf8').replace(/\r\n/g, '\n');

const under = (place, names) => names.flat().map((name) => `${place}.${name}`);

/** Every field the reader takes, by its place. */
const TAKEN = [
  ...DESCRIPTION_FIELDS.flat(),
  ...under('install', FIELDS.install),
  ...under('install.into', FIELDS.into),
  ...under('capabilities.<key>', FIELDS.capability),
  ...under('capabilities.<key>.commands[]', FIELDS.command),
  ...Object.entries(OWN_FIELDS).flatMap(([key, names]) => under(`capabilities.${key}`, names)),
  ...under('capabilities.config.file', FIELDS.configFile),
  ...under('capabilities.config.file.values[]', FIELDS.configValue),
  ...under('beyond[]', FIELDS.beyond),
  ...under('settings[]', SETTING_FIELDS.setting),
  ...under('settings[].choices[]', SETTING_FIELDS.choice),
  ...under('settings[].clouds[]', SETTING_FIELDS.cloud),
];

/** The rows of the tables of the page whose first head cell is `head`, as lists of cells. */
function rowsUnder(head) {
  const tables = PAGE.split('\n\n').map((block) => block.split('\n')).filter(([first]) => first.startsWith(`| ${head} |`));
  return tables.flatMap((lines) => lines.slice(2).map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim())));
}

const named = (cell) => cell.replace(/^`|`$/g, '');

const EXAMPLE_FILES = {
  'autopilot-kit.json': '{"root": "kit/", "files": ["tools/", "docs/clouds/"], "seeds": ["docs/cases.md"]}',
  'kit/tools/loop.mjs': 'export const steps = { begin, next, note };\n',
  'kit/tools/form.mjs': 'checkForm();\n',
  'kit/tools/cloud.mjs': 'export function sendRun() {}\n',
  'kit/tools/settings.mjs': "export const SETTINGS = ['pace', 'night', 'runOn'];\n",
  'kit/docs/clouds/example.md': '# Example Cloud\n\n## What the owner sets up\n\nAn account.\n',
  'kit/docs/cases.md': '# Test cases\n',
};

test('TC-kit-description-06 the tables of the page name every field the reader takes and no other, its kinds and what is done with the unknown', () => {
  const unknown = rowsUnder('It meets').map(([met, done]) => `${met} ${done}`);
  const [keys] = sectionOf(PAGE, 'The file').match(/A key is one of .*? and `longRuns`/);

  assert.deepEqual(rowsUnder('Field').map(([field]) => named(field)).sort(), [...TAKEN].sort());
  assert.deepEqual([...keys.matchAll(/`(\w+)`/g)].map(([, key]) => key), CAPABILITIES);
  assert.deepEqual(rowsUnder('Kind').map(([kind]) => named(kind)), KINDS);
  assert.deepEqual(KINDS, ['number', 'yesNo', 'oneOf']);
  for (const [met, done] of [['An unknown field', 'Leaves out the field and names it'], ['An unknown `kind`', 'Leaves out the whole setting and names it'], ['An unknown item form', 'Leaves out the entry and names it']]) {
    assert.equal(unknown.filter((row) => row.startsWith(met) && row.includes(done)).length, 1, met);
  }
});

test('TC-kit-description-06 the example of the page is described whole on a kit that holds what it names', () => {
  const [, example] = /```json\n([\s\S]*?)\n```/.exec(sectionOf(PAGE, 'An example'));
  const kit = fakeKit(TAG, { files: { ...EXAMPLE_FILES, [DESCRIPTION]: example } });

  const run = describeAt(kit.url);

  assert.equal(run.status, 0, run.stdout + run.stderr);
  const { by, leftOut, has, settings } = answerOf(run);
  assert.deepEqual({ by, leftOut, has, settings }, { by: 'kit', leftOut: [], has: ['start', 'tasks', 'formCheck', 'cloudChecks'], settings: ['pace.tasks', 'pace.night', 'checks.runOn'] });
});
