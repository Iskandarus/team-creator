import { EDIT_BRANCH, VENDOR_RULE, commitProjectEdits, editSpec, git, runRead, shown } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { buildOn, changedOn, mergedTeam, messagesOn, proposeOn, specOn } from '../../build/described-kit/support.mjs';
import { statusOf } from '../../setup/kit-check/named-kit.mjs';
import { loopKit } from '../../setup/kit-profile/support.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const IN_ISSUES = { tasks: { commands: [{ run: './loop.sh --tasks', held: 'loop.sh' }], words: { task: 'issue' } } };
const ISSUE_TEMPLATES = ['bug.md', 'config.yml', 'task.md'].map((name) => `.github/ISSUE_TEMPLATE/${name}`);

/** Builds and proposes the edit `spec` on `repo`, both with exit 0. */
function edited(repo, spec) {
  const built = buildOn(repo, spec);
  const proposed = proposeOn(repo);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.deepEqual([built.left, proposed.left], [[], []]);
  return { answer: JSON.parse(built.stdout), pull: proposed.pulls[0] };
}

const subjectFor = (repo, path) => git(['log', '-1', '--format=%s', `main..${EDIT_BRANCH}`, '--', path], repo);

test('TC-described-kit-02 a team on a kit with the core alone is read and edited by the record of the creator', () => {
  const spec = specOn(loopKit());
  const { repo } = mergedTeam(spec);
  commitProjectEdits(repo);

  const read = JSON.parse(runRead(repo).stdout);
  const { answer, pull } = edited(repo, editSpec(spec));

  assert.deepEqual([read.mode, read.roles, read.testers, read.uncovered], ['edit', { core: ['cmd/', 'internal/'], docs: ['docs/'] }, [], ['src/']]);
  assert.deepEqual([answer.mode, answer.stateNotIgnored], ['edit', []]);
  assert.ok(changedOn(repo, EDIT_BRANCH).includes('.claude/agents/web.md'));
  assert.deepEqual(shown(repo, EDIT_BRANCH, 'CLAUDE.md'), shown(repo, 'main', 'CLAUDE.md'));
  assert.ok(shown(repo, EDIT_BRANCH, 'CLAUDE.md').toString('utf8').includes(VENDOR_RULE));
  assert.ok(pull.body.split('\n').includes('--- CLAUDE.md (as the creator wrote it)'), pull.body);
  assert.deepEqual([pull.body, pull.title, ...messagesOn(repo, EDIT_BRANCH)].filter((text) => text.includes('autopilot.config.json')), []);
  assert.deepEqual([statusOf(repo), git(['branch', '--show-current'], repo)], ['', 'main']);
});

test('TC-described-kit-10 an edit on a corrected profile whose tasks are files removes the issue templates and says so', () => {
  const kit = loopKit();
  const { repo } = mergedTeam(specOn(kit, { capabilities: IN_ISSUES }));
  const held = (ref) => ISSUE_TEMPLATES.filter((path) => shown(repo, ref, path) !== null);

  edited(repo, specOn(kit));

  assert.deepEqual([held('main'), held(EDIT_BRANCH)], [ISSUE_TEMPLATES, []]);
  for (const path of ISSUE_TEMPLATES) assert.equal(subjectFor(repo, path), 'Update the pull request template and remove the issue templates');
});

test('TC-described-kit-10 an edit that removes no issue template keeps the heading of its templates commit', () => {
  const kit = loopKit();
  const { repo } = mergedTeam(specOn(kit, { capabilities: { roadmap: { files: ['loop.sh'] }, ...IN_ISSUES } }));

  edited(repo, specOn(kit, { capabilities: IN_ISSUES }));

  assert.equal(subjectFor(repo, '.github/ISSUE_TEMPLATE/task.md'), 'Update the issue and pull request templates');
});

test('a state folder a corrected profile adds is named in the answer and in the description of the edit', () => {
  const kit = loopKit();
  const { repo } = mergedTeam(specOn(kit));

  const { answer, pull } = edited(repo, specOn(kit, { state: ['.loop/', 'var/kit/'] }));

  assert.deepEqual(answer.stateNotIgnored, ['var/kit/']);
  assert.deepEqual(changedOn(repo, EDIT_BRANCH), ['.claude/autopilot-team.lock.json']);
  assert.ok(pull.body.includes("### State folders of the kit the project's `.gitignore` does not name\n\n- `var/kit/`: the kit keeps the state of its runs there, and an edit writes no `.gitignore`; the owner adds this line to it.\n"), pull.body);
});
