import { EDIT_BRANCH, TEAM_RECORD, VENDOR_RULE, branches, buildAndPropose, bulletsUnder, commitProjectEdits, editSpec, git, mergedProject, recordAt, sectionText, shown, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders } from '../support.mjs';

after(removeTempFolders);

const EDITED = ['CLAUDE.md', '.claude/agents/core.md'];

function editedTeam() {
  const project = mergedProject(specOf('go-cli'));
  const before = recordAt(project.repo, 'main');
  commitProjectEdits(project.repo);
  git(['push', '-q', 'origin', 'main'], project.repo);
  return { ...project, before, main: git(['rev-parse', 'main'], project.repo) };
}

test('TC-creator-edit-mode-03 an edit build keeps the two files the project edited and proposes the rest on creator/edit-team', () => {
  const { repo, origin, before, main } = editedTeam();

  const { built, proposed, pulls } = buildAndPropose(repo, editSpec());

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.deepEqual(branches(repo), [EDIT_BRANCH, 'main']);
  const changed = git(['diff', '--name-only', `main...${EDIT_BRANCH}`], repo).split('\n');
  for (const path of ['.claude/agents/web.md', 'autopilot.config.json', TEAM_RECORD]) assert.ok(changed.includes(path), `${path} is not in the diff`);
  for (const path of EDITED) {
    assert.ok(!changed.includes(path), `${path} is in the diff`);
    assert.deepEqual(shown(repo, EDIT_BRANCH, path), shown(repo, 'main', path));
  }
  assert.ok('web' in JSON.parse(shown(repo, EDIT_BRANCH, 'autopilot.config.json')).roles);
  const record = recordAt(repo, EDIT_BRANCH);
  for (const path of EDITED) assert.equal(record.files[path], before.files[path], `${path} has a new hash`);
  assert.ok(shown(repo, EDIT_BRANCH, 'CLAUDE.md').toString().includes(VENDOR_RULE));

  const pull = pulls();
  assert.equal(pull.length, 1);
  assert.equal(pull[0].base, 'main');
  assert.equal(pull[0].head, EDIT_BRANCH);
  assert.deepEqual(bulletsUnder(pull[0].body, 'Files the project edited, kept as they are').sort(), [...EDITED].sort());
  const rules = sectionText(pull[0].body, 'Files the project edited, kept as they are').split('\n').find((line) => line.startsWith('- `CLAUDE.md`'));
  assert.match(rules, /the section "Releases" was not applied/i);

  assert.equal(git(['rev-parse', 'main'], repo), main);
  assert.equal(git(['--git-dir', origin, 'rev-parse', 'main'], repo), main);
  assert.doesNotMatch(git(['log', '--format=%B', `main..${EDIT_BRANCH}`], repo), /co-authored-by/i);
});

test('TC-creator-edit-mode-03 the pull request shows the creator version of an edited file as a collapsed diff and never writes it', () => {
  const { repo } = editedTeam();

  const { proposed, pulls } = buildAndPropose(repo, editSpec());

  assert.equal(proposed.status, 0, proposed.stderr);
  const [{ body }] = pulls();
  const at = body.indexOf('<details><summary>What the creator changes in <code>CLAUDE.md</code>');
  assert.ok(at !== -1, body);
  const diff = body.slice(at, body.indexOf('</details>', at));
  assert.match(diff, /^\+## Releases$/m);
  assert.match(diff, /^\+- A release is a tag v<major>\.<minor>\.<patch> on main\.$/m);
  assert.doesNotMatch(diff, /^-.*Never edit vendor/m);
  assert.ok(!body.includes('<code>.claude/agents/core.md</code>'), 'a diff for core.md, where the creator changes nothing');
  assert.match(sectionText(body, 'Files the project edited, kept as they are'), /`\.claude\/agents\/core\.md` \([^)]*\)\. The creator's new version changes nothing in it\./);
  for (const ref of ['main', EDIT_BRANCH]) assert.ok(!shown(repo, ref, 'CLAUDE.md').toString().includes('## Releases'), ref);
});

test('TC-creator-edit-mode-03 an uncommitted edit of a team file makes propose refuse naming it, with no branch, no pull request and nothing stashed', () => {
  const { repo, main } = editedTeam();
  appendFileSync(join(repo, 'CLAUDE.md'), '- local note\n');
  const edited = readFileSync(join(repo, 'CLAUDE.md'), 'utf8');

  const { built, proposed, pulls, calls } = buildAndPropose(repo, editSpec());

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 1, proposed.stdout);
  assert.match(proposed.stderr, /CLAUDE\.md/);
  assert.deepEqual(branches(repo), ['main']);
  assert.deepEqual(pulls(), []);
  assert.ok(!calls().some((call) => call.startsWith('pr create')));
  assert.equal(git(['stash', 'list'], repo), '');
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), edited);
  assert.equal(git(['rev-parse', 'main'], repo), main);
});
