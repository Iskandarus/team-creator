import { CLONE } from '../../support.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { SPECS, recordedHashes } from '../kit-profile/default-team.mjs';
import { RAW_VARIANTS } from '../kit-profile/support.mjs';
import { AUTHORS_TOOLS, READING, SETTINGS, settingsText, withTools } from './support.mjs';

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

test('TC-role-rights-06 the settings of the 4 model specs and the 5 recorded runs are the recorded ones', () => {
  const recorded = recordedHashes();
  const settings = SPECS.map((path) => [path, sha256(settingsText(JSON.parse(readFileSync(join(CLONE, path), 'utf8'))))]);

  assert.equal(settings.length, 9);
  assert.deepEqual(settings, SPECS.map((path) => [path, recorded[path][SETTINGS]]));
});

test('TC-role-rights-06 a role that only reads and a server of a role change no byte of the settings', () => {
  const changed = withTools(RAW_VARIANTS.bot, { docs: READING, core: [...AUTHORS_TOOLS, 'mcp__supabase'] });

  assert.equal(settingsText(changed), settingsText(RAW_VARIANTS.bot));
});
