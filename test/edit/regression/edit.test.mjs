import { EDIT_BRANCH, buildAndPropose, git, mergedProject, shown, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const TOUCHED = '- **Regression:** before each merge the features the change touches are walked.';
const text = (repo, ref, path) => shown(repo, ref, path).toString('utf8');

function mergedEdit(repo, spec) {
  const { built, proposed } = buildAndPropose(repo, spec);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  git(['merge', '-q', '--ff-only', EDIT_BRANCH], repo);
  git(['branch', '-q', '-D', EDIT_BRANCH], repo);
}

test('TC-regression-question-04 an edit build adds the bullet and a later none takes it away again', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const first = text(repo, 'main', 'CLAUDE.md');

  mergedEdit(repo, { ...specOf('go-cli'), regression: { kind: 'touched-before-merge' } });

  const edited = text(repo, 'main', 'CLAUDE.md');
  assert.ok(edited.includes(TOUCHED));
  assert.deepEqual(JSON.parse(text(repo, 'main', '.claude/autopilot-team.lock.json')).spec.regression, { kind: 'touched-before-merge' });

  mergedEdit(repo, { ...specOf('go-cli'), regression: { kind: 'none' } });

  assert.equal(text(repo, 'main', 'CLAUDE.md'), first);
});
