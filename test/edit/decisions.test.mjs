import { EDIT_BRANCH, TEAM_RECORD, branches, buildAndPropose, bulletsUnder, editSpec, git, mergedProject, recordAt, runBuild, runPropose, sectionText, setupEnvironment, shown, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { projectWithOrigin, removeTempFolders } from '../support.mjs';

after(removeTempFolders);

const CONFIG = 'autopilot.config.json';
const EDITED = 'Files the project edited, kept as they are';

test('an edited autopilot.config.json is kept whole and the pull request names the fields the creator would set, not the project edit', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const config = JSON.parse(readFileSync(join(repo, CONFIG), 'utf8'));
  writeFileSync(join(repo, CONFIG), `${JSON.stringify({ ...config, worktrees: { ...config.worktrees, copy: ['notes.txt'] } }, null, 2)}\n`);
  git(['commit', '-q', '-am', 'Copy the notes into each worktree'], repo);

  const { proposed, pulls } = buildAndPropose(repo, editSpec());

  assert.equal(proposed.status, 0, proposed.stderr);
  assert.deepEqual(shown(repo, EDIT_BRANCH, CONFIG), shown(repo, 'main', CONFIG));
  const [{ body }] = pulls();
  assert.ok(bulletsUnder(body, EDITED).includes(CONFIG), body);
  const lines = sectionText(body, EDITED).split('\n');
  const at = lines.findIndex((line) => line.startsWith(`- \`${CONFIG}\``));
  assert.match(lines[at], /kept whole\. The fields the creator would set:/);
  const fields = lines.slice(at + 1).filter((line) => line.startsWith('  - ')).map((line) => /^ {2}- `([^`]+)`/.exec(line)[1]);
  assert.ok(fields.includes('roles.web'), fields.join(', '));
  assert.ok(!fields.some((field) => field.startsWith('worktrees')), fields.join(', '));
});

for (const open of ['creator/build-team', EDIT_BRANCH]) {
  test(`the edit build refuses while ${open} is still open and writes nothing`, () => {
    const { repo } = mergedProject(specOf('go-cli'));
    git(['branch', open], repo);

    const built = runBuild(editSpec(), repo);

    assert.equal(built.status, 1, built.stdout);
    assert.ok(built.stderr.includes(`The branch ${open} is still open`), built.stderr);
    assert.match(built.stderr, /Nothing was written/);
    assert.equal(git(['status', '--porcelain', '--untracked-files=all'], repo), '');
  });
}

test('the edit propose refuses when a creator branch was made after the build, and commits nothing', () => {
  const { repo, main } = mergedProject(specOf('go-cli'));
  assert.equal(runBuild(editSpec(), repo).status, 0);
  git(['branch', EDIT_BRANCH], repo);

  const fake = setupEnvironment();
  const proposed = runPropose(repo, fake.env);

  assert.equal(proposed.status, 1, proposed.stdout);
  assert.match(proposed.stderr, /creator\/edit-team is still open/);
  assert.match(proposed.stderr, /Nothing was committed/);
  assert.deepEqual(fake.model().pulls ?? [], []);
  assert.equal(git(['rev-parse', 'main'], repo), main);
});

test('a team made by hand with no record keeps its files as the project own, adds only the missing ones and starts the record from them', () => {
  const { repo } = projectWithOrigin();
  mkdirSync(join(repo, '.claude', 'agents'), { recursive: true });
  const own = { 'CLAUDE.md': '# Rules made by hand\n', '.claude/agents/core.md': '# Core made by hand\n' };
  for (const [path, text] of Object.entries(own)) writeFileSync(join(repo, path), text);
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'Add a team made by hand'], repo);

  const { built, proposed } = buildAndPropose(repo, specOf('go-cli'));

  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual(JSON.parse(built.stdout).kept.sort(), Object.keys(own).sort());
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.deepEqual(branches(repo), ['creator/build-team', 'main']);
  const changed = git(['diff', '--name-only', 'main...creator/build-team'], repo).split('\n');
  for (const path of Object.keys(own)) assert.ok(!changed.includes(path), `${path} is in the diff`);
  assert.ok(changed.includes(TEAM_RECORD));
  const record = recordAt(repo, 'creator/build-team');
  for (const path of Object.keys(own)) assert.ok(!(path in record.files), `${path} is in the record`);
});
