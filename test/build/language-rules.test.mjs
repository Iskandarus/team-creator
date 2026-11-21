import { git, projectWithOrigin, removeTempFolders, runBuild, runPropose, sectionOf, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { proposalBody } from '../../build/render/body.mjs';
import { keptFindings } from '../../compare/files/kept.mjs';
import { isTeamPath } from '../../build/render/files.mjs';
import { readTeam } from '../../edit/read.mjs';

after(removeTempFolders);

const OWN_RULES = '# Our rules\n\nWe write tests first.\n';
const STRINGS_RULE = 'No interface string in code: Russian text lives only in locales/ru.json.';

const russianSpec = () => {
  const spec = specOf('go-cli');
  return { ...spec, owner: { ...spec.owner, language: 'Russian' }, rules: [...spec.rules, { title: 'Strings', bullets: [STRINGS_RULE] }] };
};

function projectWith(files) {
  const project = projectWithOrigin();
  for (const [path, text] of Object.entries(files)) writeFileSync(join(project.repo, path), text);
  git(['add', '-A'], project.repo);
  git(['commit', '-q', '--allow-empty', '-m', 'Add the project files'], project.repo);
  return project;
}

test("a project that keeps its own CLAUDE.md gets the team's language rules in .claude/CLAUDE.md, its own file untouched", () => {
  const { repo } = projectWith({ 'CLAUDE.md': OWN_RULES });

  const built = runBuild(russianSpec(), repo);

  assert.equal(built.status, 0, built.stderr);
  const result = JSON.parse(built.stdout);
  assert.ok(result.kept.includes('CLAUDE.md'));
  assert.ok(result.written.includes('.claude/CLAUDE.md'));
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), OWN_RULES);
  const aside = readFileSync(join(repo, '.claude', 'CLAUDE.md'), 'utf8');
  assert.match(aside, /Everything that goes into git is English/);
  assert.match(aside, /Russian is for people, outside git/);
  assert.ok(aside.includes(`- ${STRINGS_RULE}`));
  assert.doesNotMatch(aside, /## Rules of the work|## Checks/);
});

test('a strings rule named by its title alone, its bullets naming the files, still goes into the aside', () => {
  const { repo } = projectWith({ 'CLAUDE.md': OWN_RULES });
  const bullet = 'Every text a person sees is a key in front-end/locales/ru.ts and src-tauri/src/i18n.rs.';
  const spec = specOf('go-cli');

  const built = runBuild({ ...spec, owner: { ...spec.owner, language: 'Russian' }, rules: [...spec.rules, { title: 'No interface string in code', bullets: [bullet] }] }, repo);

  assert.equal(built.status, 0, built.stderr);
  const aside = readFileSync(join(repo, '.claude', 'CLAUDE.md'), 'utf8');
  assert.ok(aside.includes('## No interface string in code'), aside);
  assert.ok(aside.includes(`- ${bullet}`), aside);
});

test('a project with no CLAUDE.md of its own gets the language rules in its CLAUDE.md alone, the same words as the aside', () => {
  const own = projectWith({ 'CLAUDE.md': OWN_RULES });
  const fresh = projectWith({});

  assert.equal(runBuild(russianSpec(), own.repo).status, 0);
  const built = runBuild(russianSpec(), fresh.repo);

  assert.equal(built.status, 0, built.stderr);
  assert.ok(!existsSync(join(fresh.repo, '.claude', 'CLAUDE.md')));
  const written = sectionOf(readFileSync(join(fresh.repo, 'CLAUDE.md'), 'utf8'), 'Language').trim();
  const aside = sectionOf(readFileSync(join(own.repo, '.claude', 'CLAUDE.md'), 'utf8'), 'Language');
  assert.ok(aside.startsWith(written), aside);
});

test("a project that ignores .claude/* and keeps its own CLAUDE.md lets git see the aside too, and the team is proposed with the project's files kept", () => {
  const { repo, env } = projectWith({ 'CLAUDE.md': OWN_RULES, '.gitignore': '.claude/*\n' });

  const built = runBuild(russianSpec(), repo);

  assert.equal(built.status, 0, built.stderr);
  assert.ok(JSON.parse(built.stdout).gitignoreAdded.includes('!.claude/CLAUDE.md'));
  const proposed = runPropose(repo, env);
  assert.equal(proposed.status, 0, proposed.stderr);
  const files = git(['ls-tree', '-r', '--name-only', 'creator/build-team'], repo).split('\n');
  assert.ok(files.includes('.claude/CLAUDE.md'));
  assert.deepEqual(keptFindings(repo, { branch: 'creator/build-team' }), []);
});

test('the pull request says where the language rules went when the project keeps its own CLAUDE.md', () => {
  const body = proposalBody({ spec: russianSpec(), build: { written: ['.claude/CLAUDE.md'], kept: ['CLAUDE.md'] }, form: 'clean' });

  assert.match(body, /### The team's language rules beside the project's CLAUDE\.md/);
  assert.match(body, /`\.claude\/CLAUDE\.md`/);
});

test('after the merge the edit build keeps the aside as a team file and the read step counts it as one', () => {
  const { repo, env } = projectWith({ 'CLAUDE.md': OWN_RULES });
  assert.equal(runBuild(russianSpec(), repo).status, 0);
  assert.equal(runPropose(repo, env).status, 0);
  git(['merge', '-q', '--ff-only', 'creator/build-team'], repo);
  git(['branch', '-q', '-D', 'creator/build-team'], repo);
  const spec = russianSpec();

  const built = runBuild({ ...spec, rules: [...spec.rules, { title: 'Releases', bullets: ['A release is one tag the owner pushes.'] }] }, repo);

  assert.equal(built.status, 0, built.stderr);
  const result = JSON.parse(built.stdout);
  assert.equal(result.mode, 'edit');
  assert.ok(!result.deleted.includes('.claude/CLAUDE.md'), built.stdout);
  assert.ok(result.kept.includes('CLAUDE.md'), built.stdout);
  assert.match(readFileSync(join(repo, '.claude', 'CLAUDE.md'), 'utf8'), /Everything that goes into git is English/);
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), OWN_RULES);
  assert.ok(isTeamPath('.claude/CLAUDE.md'));
  assert.ok(readTeam(repo).unchanged.includes('.claude/CLAUDE.md'));
});
