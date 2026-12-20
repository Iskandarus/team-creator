import { agentsOf, defaultTeams, isAgent, lastLineOf, specsRead, timesIn } from './support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { teamFiles } from '../../../build/render/files.mjs';
import { shippedProfile as rawProfile } from '../../setup/kit-profile/support.mjs';
import { loop } from '../kit-profile/own-words/support.mjs';
import { differing, profileWith, profileWithout, teamOn } from '../kit-profile/support.mjs';

const ARCHIVE = 'scripts/autopilot/run/decisions/archive.mjs';
const SENTENCE = ' Older decisions are in `decisions/archive/`, under the same file names (there may be none yet): do not read them at start, grep them when in doubt whether the owner has already decided something.';

function journalWithout(item) {
  const { journal } = rawProfile().capabilities;
  return profileWith({ capabilities: { journal: { ...journal, files: (journal.files ?? []).filter((path) => path !== item) } } });
}

test('TC-decisions-archive-01 every agent is told of the archive of the decisions at the end of Decisions first, and no other file names it', () => {
  let seen = 0;
  for (const { path, team } of defaultTeams()) {
    for (const [name, text] of agentsOf(team)) {
      seen += 1;
      assert.equal(timesIn(text, SENTENCE), 1, `${path} ${name}`);
      const paragraph = text.split('\n').find((line) => line.startsWith('Your first step, before the work: read '));
      assert.ok(paragraph.endsWith(`never go on as if there were no decisions.${SENTENCE}`), `${path} ${name}`);
      if (name !== 'test-designer') assert.equal(lastLineOf(text, 'Decisions first'), paragraph, `${path} ${name}`);
    }
    assert.deepEqual([...team].filter(([file, text]) => !isAgent(file) && text.includes('decisions/archive/')), [], path);
  }
  assert.equal(seen, 69);
});

const textsOf = (value) => (typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(textsOf));

/** `text` without what the owner's answers themselves say of an archive. */
const withoutAnswers = (text, spec) => textsOf(spec).filter((answer) => /archive/i.test(answer)).reduce((rest, answer) => rest.replaceAll(answer, ''), text);

const KITS = {
  '(a) a kit whose journal does not name the archive': [() => journalWithout(ARCHIVE), true],
  '(b) a kit without a journal': [() => profileWithout(['journal'])],
  '(c) a kit without a journal that names the archive at its start': [() => profileWith({ capabilities: { journal: 'lacks' }, atStart: [ARCHIVE] })],
  '(d) the loop kit with the core alone': [loop],
};

for (const [kit, [profile, isDefaultBeside]] of Object.entries(KITS)) {
  test(`TC-decisions-archive-02 no file of a team names an archive on ${kit}`, () => {
    for (const { path, spec } of specsRead()) {
      const team = teamOn(spec, profile());

      assert.deepEqual([...team].filter(([, text]) => /archive/i.test(withoutAnswers(text, spec))).map(([file]) => `${path} ${file}`), []);
      if (!isDefaultBeside) continue;
      const usual = teamFiles(spec, { aside: true });
      assert.deepEqual(differing(team, usual), [...usual.keys()].filter(isAgent));
      for (const file of [...usual.keys()].filter(isAgent)) assert.equal(team.get(file), usual.get(file).replace(SENTENCE, ''), `${path} ${file}`);
    }
  });
}
