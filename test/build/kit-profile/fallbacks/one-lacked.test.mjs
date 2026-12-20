import { OF_ITS_OWN, VARIANTS, deadLinks, differing, emptySections, profileWith, profileWithout, scan, teamOn, unfilled } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { NAMES } from '../names.mjs';

const CAPABILITIES = ['config', 'formCheck', 'commitHooks', 'board', 'roadmap', 'review'];
const SKILL = 'scripts/autopilot/skill.mjs';
const NAMED_AT_START = {
  update: 'scripts/autopilot/kit/kit.mjs: command update',
  config: 'scripts/autopilot/config/load.mjs',
  worktrees: `${SKILL}: step begin`,
  formCheck: 'scripts/check-repo-form.mjs',
  commitHooks: 'scripts/form/check-commit-messages.mjs',
  board: `${SKILL}: step status`,
  roadmap: 'scripts/autopilot/parallel/rows/queue.mjs',
  review: `${SKILL}: step round`,
};
const NAMES_OF_ITS_OWN = ['config', 'commitHooks', 'board', 'review'];

function withoutKitFilesSection(text) {
  const lines = text.split('\n');
  const start = lines.indexOf('## Kit files');
  if (start === -1) return text;
  const next = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  return [...lines.slice(0, start), ...lines.slice(next === -1 ? lines.length : next)].join('\n');
}

for (const [variant, spec] of Object.entries(VARIANTS)) {
  for (const key of CAPABILITIES) {
    test(`TC-kit-fallbacks-01 the documents of a team name nothing of what its kit lacks and say what is done instead: ${key}, channel ${variant}`, () => {
      const profile = profileWithout([key]);
      const { path, text } = NAMES[key].fallback;

      const team = teamOn(spec, profile);

      assert.deepEqual(scan(team, key, spec, profile), []);
      assert.equal(team.get(path).split(text).length, 2, `${path} says once: ${text}`);
      assert.ok(!teamOn(spec, shippedProfile()).get(path).includes(text), `the default ${path} says: ${text}`);
    });
  }

  test(`TC-kit-fallbacks-01 a kit that lacks update gets the default documents but for the section on kit files, channel ${variant}`, () => {
    const lacking = teamOn(spec, profileWithout(['update']));
    const shipped = teamOn(spec, shippedProfile());

    const changed = differing(lacking, shipped);
    assert.ok(changed.includes('CLAUDE.md'), changed.join(', '));
    for (const path of changed) {
      assert.ok(['CLAUDE.md', '.claude/CLAUDE.md'].includes(path), path);
      assert.equal(lacking.get(path), withoutKitFilesSection(shipped.get(path)), path);
    }
  });

  test(`an optional part the kit lacks stays out of the documents when start names its item, channel ${variant}`, () => {
    for (const [key, item] of Object.entries(NAMED_AT_START)) {
      const team = teamOn(spec, profileWith({ capabilities: { [key]: 'lacks' }, atStart: [item] }));

      assert.deepEqual(differing(team, teamOn(spec, profileWithout([key]))), [], key);
    }
  });

  test(`a kit with an optional part of its own gets whole documents without the sentence of a kit that lacks it, channel ${variant}`, () => {
    for (const key of Object.keys(NAMED_AT_START)) {
      const profile = profileWith({ capabilities: { [key]: OF_ITS_OWN } });
      const { fallback } = NAMES[key];

      const team = teamOn(spec, profile);

      if (fallback && key !== 'config') assert.ok(!team.get(fallback.path).includes(fallback.text), key);
      if (NAMES_OF_ITS_OWN.includes(key)) assert.deepEqual(scan(team, key, spec, profile), []);
      assert.deepEqual([...deadLinks(team), ...emptySections(team), ...unfilled(team)], [], key);
    }
  });
}
