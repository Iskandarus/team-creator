import { CLONE } from '../../support.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { recordedHashes } from '../kit-profile/default-team.mjs';
import { denying } from '../permissions/matcher.mjs';
import { SECTION, addedRules, settingsWith, teamWith } from './support.mjs';

const WITHOUT = ['specs/go-cli.json', 'specs/python-pipeline.json', 'specs/web-front-end.json', 'runs/agent-office-empty/spec.json'];
const COPIED = ['config/local.env'];

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const teamOf = (path) => [...teamFiles(validSpec(JSON.parse(readFileSync(join(CLONE, path), 'utf8'))), { aside: true })];

test('TC-secret-files-05 a spec that names no file with secrets builds the files it built before', () => {
  const recorded = recordedHashes();
  const teams = WITHOUT.map((path) => [path, teamOf(path)]);

  assert.equal(teams.flatMap(([, files]) => files).length, 91);
  for (const [path, files] of teams) {
    assert.deepEqual(Object.fromEntries(files.map(([file, text]) => [file, sha256(text)])), recorded[path], path);
    assert.deepEqual(files.filter(([, text]) => text.includes(`## ${SECTION}`) || text.includes('Read(')).map(([file]) => file), [], path);
  }
});

test('TC-secret-files-05 a file with secrets is still copied into a worktree, and no rule stops the step that copies it', () => {
  const { worktrees } = JSON.parse(teamWith(COPIED).get('autopilot.config.json'));
  const { deny } = settingsWith(COPIED).permissions;
  const added = addedRules(COPIED);

  assert.deepEqual(worktrees, { folder: '../csvtidy-wt', copy: COPIED });
  assert.equal(added.length, 2);
  assert.deepEqual(added.filter((entry) => !entry.startsWith('Read(')), []);
  assert.deepEqual(denying(deny, 'node scripts/autopilot/skill.mjs begin 5'), []);
});
