import { full } from './support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { recordedHashes, teamHashes } from '../kit-profile/default-team.mjs';

const SETTINGS = '.claude/settings.json';

/** The model a target that names no models is handed for `raw` when the team is rendered for it alone. */
function handed(raw) {
  let given;
  const keeping = { name: 'keeping', files: (model) => { given = model; return { agents: new Map(), rules: new Map() }; } };
  teamFiles(validSpec(raw), { targets: [keeping] });
  return given;
}

const strengthOf = ({ tier, work }) => ({ tier, work });

const toolsLines = (files) => [...files].flatMap(([path, text]) => text.split('\n').filter((line) => line.startsWith('tools:')).map((line) => `${path} ${line}`));

test('TC-role-tier-02 a target that names no models is handed the tier and the kinds of work of every role and tester', () => {
  const { roles, testers } = handed(full({ core: { tier: 'strong', work: ['plan', 'code', 'plan'] } }));

  assert.deepEqual(Object.fromEntries([...roles, ...testers].map((member) => [member.name, strengthOf(member)])), {
    core: { tier: 'strong', work: ['plan', 'code'] },
    docs: { tier: undefined, work: ['code'] },
    'qa-desktop': { tier: 'main', work: ['test'] },
  });
});

test('TC-role-tier-02 the kinds of work change no file of a Claude Code team', () => {
  const work = { core: { work: ['plan', 'review'] }, docs: { work: ['mechanical'] }, 'qa-desktop': { work: ['review', 'test'] } };
  const [given, without] = [full(work), full()].map((raw) => teamFiles(validSpec(raw)));

  assert.deepEqual([...given], [...without]);
  assert.equal(given.get(SETTINGS), without.get(SETTINGS));
  assert.equal(toolsLines(given).length, 6);
  assert.deepEqual(toolsLines(given), toolsLines(without));
});

test('TC-role-tier-02 the model specs and the recorded runs keep the recorded hashes', () => {
  assert.deepEqual(teamHashes(), recordedHashes());
});
