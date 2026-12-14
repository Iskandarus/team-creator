import { git, projectWithOrigin, removeTempFolders, runBuild, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const OWN_RULES = '# Our rules\n\nWe write tests first.\n';
const BULLET = '- **Regression:** before each merge the features the change touches are walked.';

function projectKeepingItsRules() {
  const project = projectWithOrigin();
  writeFileSync(join(project.repo, 'CLAUDE.md'), OWN_RULES);
  git(['add', '-A'], project.repo);
  git(['commit', '-q', '-m', 'Add the project rules'], project.repo);
  return project.repo;
}

function asideOf(regression) {
  const repo = projectKeepingItsRules();
  const result = runBuild({ ...specOf('go-cli'), ...(regression === undefined ? {} : { regression }) }, repo);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), OWN_RULES);
  return readFileSync(join(repo, '.claude', 'CLAUDE.md'), 'utf8');
}

test('TC-regression-question-05 a project that keeps its own CLAUDE.md gets a Regression section with the one bullet in the aside', () => {
  const aside = asideOf({ kind: 'touched-before-merge' });

  const start = aside.indexOf('## Regression\n');
  assert.notEqual(start, -1, aside);
  assert.equal(aside.slice(start).trimEnd(), `## Regression\n\n${BULLET}`);
  assert.ok(aside.includes('Everything that goes into git is English'));
});

test('TC-regression-question-05 with the kind none or no field the aside holds no Regression section and is the same', () => {
  const none = asideOf({ kind: 'none' });
  const absent = asideOf(undefined);

  assert.equal(none, absent);
  assert.ok(!none.includes('## Regression'));
});

import { proposalBody } from '../../../build/render/body.mjs';

const ASIDE_BUILD = { written: ['.claude/CLAUDE.md'], kept: ['CLAUDE.md'] };
const bodyOf = (regression) => proposalBody({ spec: { ...specOf('go-cli'), ...(regression === undefined ? {} : { regression }) }, build: ASIDE_BUILD, form: 'clean' });

test('TC-regression-question-07 the pull request says the regression rule the owner chose went to .claude/CLAUDE.md', () => {
  const body = bodyOf({ kind: 'touched-before-merge' });
  const section = body.slice(body.indexOf("### The team's language rules beside"));

  assert.match(section, /the Regression section with the rule the owner chose/);
  assert.match(section, /The other sections the creator writes into a team's `CLAUDE.md` are not applied\./);
});

test('TC-regression-question-07 with the kind none or no field the description is byte for byte the one without a regression', () => {
  const plain = bodyOf(undefined);

  assert.equal(bodyOf({ kind: 'none' }), plain);
  assert.equal(bodyOf({ kind: 'own', rule: 'we walk it twice' }).includes('the Regression section'), true);
  assert.doesNotMatch(plain, /Regression/);
});
