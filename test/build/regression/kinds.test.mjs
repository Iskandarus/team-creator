import { filesUnder, git, projectWithOrigin, removeTempFolders, runBuild, sectionOf, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const RECORD = '.claude/autopilot-team.lock.json';
const OWN_RULE = 'the nightly run of the whole suite is the regression.';

const BULLETS = [
  [{ kind: 'full-then-partial' }, '- **Regression:** before the first release every feature is walked once; before each later release the features new since the last release, the features touched since then and the features related to those are walked.'],
  [{ kind: 'touched-before-merge' }, '- **Regression:** before each merge the features the change touches are walked.'],
  [{ kind: 'merge-only' }, '- **Regression:** the checks before a merge are the whole regression; nothing more is run before a release.'],
  [{ kind: 'own', rule: OWN_RULE }, `- **Regression:** ${OWN_RULE}`],
];

const withRegression = (regression) => ({ ...specOf('go-cli'), ...(regression === undefined ? {} : { regression }) });

function built(regression) {
  const { repo } = projectWithOrigin();
  const result = runBuild(withRegression(regression), repo);
  return { repo, result };
}

const teamFiles = (repo) => filesUnder(repo, ['.git']).filter((path) => path !== RECORD);

for (const [regression, bullet] of BULLETS) {
  test(`TC-regression-question-01 the kind ${regression.kind} is the last bullet of Testing discipline, once, and the record keeps the field`, () => {
    const { repo, result } = built(regression);

    assert.equal(result.status, 0, result.stderr);
    const discipline = sectionOf(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), 'Testing discipline').trimEnd();
    assert.equal(discipline.split('\n').at(-1), bullet);
    assert.equal(discipline.split(bullet).length, 2);
    assert.deepEqual(JSON.parse(readFileSync(join(repo, RECORD), 'utf8')).spec.regression, regression);
  });
}

test('TC-regression-question-02 the kind none leaves every team file as an absent field does, and no CLAUDE.md names a regression', () => {
  const none = built({ kind: 'none' });
  const absent = built(undefined);

  assert.equal(none.result.status, 0, none.result.stderr);
  assert.equal(absent.result.status, 0, absent.result.stderr);
  const files = teamFiles(none.repo);
  assert.deepEqual(files, teamFiles(absent.repo));
  for (const path of files) {
    const text = readFileSync(join(none.repo, path));
    assert.ok(text.equals(readFileSync(join(absent.repo, path))), path);
    if (path.endsWith('CLAUDE.md')) assert.ok(!text.toString('utf8').includes('**Regression:**'), path);
  }
  assert.deepEqual(JSON.parse(readFileSync(join(none.repo, RECORD), 'utf8')).spec.regression, { kind: 'none' });
  assert.ok(!('regression' in JSON.parse(readFileSync(join(absent.repo, RECORD), 'utf8')).spec));
});

const WRONG = [
  ['merge-only', 'team spec: regression must be an object.'],
  [{}, 'team spec: regression.kind is missing.'],
  [{ kind: 'weekly' }, 'team spec: regression.kind must be one of none, full-then-partial, touched-before-merge, merge-only, own.'],
  [{ kind: 'own' }, 'team spec: regression.rule is missing.'],
  [{ kind: 'merge-only', rule: 'x' }, 'team spec: regression.rule is only for the kind own.'],
];

for (const [regression, line] of WRONG) {
  test(`TC-regression-question-03 the field ${JSON.stringify(regression)} stops the build with its line and writes nothing`, () => {
    const { repo } = projectWithOrigin();
    const before = git(['status', '--porcelain'], repo);

    const result = runBuild(withRegression(regression), repo);

    assert.equal(result.status, 1);
    assert.equal(result.stderr.trim(), line);
    assert.equal(git(['status', '--porcelain'], repo), before);
  });
}
