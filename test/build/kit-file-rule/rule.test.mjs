import { filesUnder, git, projectWithOrigin, removeTempFolders, runBuild, runPropose, sectionOf, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { proposalBody } from '../../../build/render/body.mjs';
import { LANGUAGE_ASIDE, isTeamPath } from '../../../build/render/files.mjs';
import { TEAM_RECORD, recordAt } from '../../edit/support.mjs';

after(removeTempFolders);

const HEADING = 'Kit files';
const OWN_RULES = '# Our rules\n\nWe write tests first.\n';
const WORDS = [
  'A file listed in `autopilot-kit.lock.json` is a kit file',
  'an update of the kit refuses when it differs from the lock',
  'a kit task, made in `https://github.com/Iskandarus/autopilot-kit.git`',
  'reaches the project with a kit tag',
  "the project's task, which moves the behaviour out of the kit into the project's own files and leaves the kit file as the kit ships it",
  'Editing a kit file in the project is neither',
];

const headingsIn = (text) => text.split('\n').filter((line) => line === `## ${HEADING}`).length;
const isRule = (path) => path.startsWith('.claude/rules/');

function builtOn(ownRules) {
  const project = projectWithOrigin();
  const { repo } = project;
  if (ownRules !== undefined) {
    writeFileSync(join(repo, 'CLAUDE.md'), ownRules);
    git(['add', 'CLAUDE.md'], repo);
    git(['commit', '-q', '-m', 'Add the project rules'], repo);
  }
  const built = runBuild(specOf('go-cli'), repo);
  assert.equal(built.status, 0, built.stderr);
  return { ...project, result: JSON.parse(built.stdout), textOf: (path) => readFileSync(join(repo, path), 'utf8') };
}

test('TC-kit-file-rule-01 a new team on the default kit has the rule on kit files once, in its CLAUDE.md alone', () => {
  const { repo, env, result, textOf } = builtOn();

  const claude = textOf('CLAUDE.md');
  assert.equal(headingsIn(claude), 1);
  const section = sectionOf(claude, HEADING);
  assert.deepEqual(WORDS.filter((words) => !section.includes(words)), []);
  const headings = claude.split('\n').filter((line) => line.startsWith('## '));
  assert.equal(headings[headings.indexOf(`## ${HEADING}`) - 1], '## Rules of the work');
  const agents = filesUnder(join(repo, '.claude', 'agents'));
  assert.ok(agents.length > 0);
  assert.deepEqual(agents.filter((name) => /kit files?\b/i.test(textOf(`.claude/agents/${name}`))), []);

  assert.deepEqual(result.written.filter(isRule), []);
  assert.ok(!existsSync(join(repo, '.claude', 'rules')));
  assert.equal(isTeamPath('.claude/rules/autopilot-kit.md'), false);
  const proposed = runPropose(repo, env);
  assert.equal(proposed.status, 0, proposed.stderr);
  const { files } = recordAt(repo, 'creator/build-team');
  assert.ok('CLAUDE.md' in files, TEAM_RECORD);
  assert.deepEqual(Object.keys(files).filter(isRule), []);
});

test('TC-kit-file-rule-02 a project that keeps its own CLAUDE.md gets the same section in .claude/CLAUDE.md, and the pull request says so', () => {
  const { result, textOf } = builtOn(OWN_RULES);
  const fresh = builtOn();

  assert.equal(textOf('CLAUDE.md'), OWN_RULES);
  const aside = textOf(LANGUAGE_ASIDE);
  assert.equal(headingsIn(aside), 1);
  assert.equal(sectionOf(aside, HEADING).trim(), sectionOf(fresh.textOf('CLAUDE.md'), HEADING).trim());
  assert.notEqual(sectionOf(aside, 'Language'), '');
  assert.ok(!aside.includes('## Rules of the work'));
  const [title, , intro] = aside.split('\n');
  assert.equal(title, '# The language and kit file rules of the team');
  assert.ok(intro.endsWith("so the team's language rules and its rule on kit files hold here."), intro);

  const body = proposalBody({ spec: specOf('go-cli'), build: result, form: 'clean' });
  const sentence = body.split('\n').find((line) => line.startsWith('The project keeps its own `CLAUDE.md`'));
  assert.ok(sentence.includes('the Kit files section with the rule on a change the project needs in a kit file'), sentence);
});

test('TC-kit-file-rule-02 the aside sentence joins the Kit files section with "and" when the project has no regression rule', () => {
  const { result } = builtOn(OWN_RULES);

  const body = proposalBody({ spec: specOf('go-cli'), build: result, form: 'clean' });
  const sentence = body.split('\n').find((line) => line.startsWith('The project keeps its own `CLAUDE.md`'));
  assert.ok(sentence.includes('the rule on where user-visible text lives, and the Kit files section with the rule on a change the project needs in a kit file. The other sections'), sentence);
});

test('TC-kit-file-rule-02 the aside sentence lists the Regression section after the Kit files section when the project has a regression rule', () => {
  const { result } = builtOn(OWN_RULES);

  const body = proposalBody({ spec: { ...specOf('go-cli'), regression: { kind: 'touched-before-merge' } }, build: result, form: 'clean' });
  const sentence = body.split('\n').find((line) => line.startsWith('The project keeps its own `CLAUDE.md`'));
  assert.ok(sentence.includes('the rule on where user-visible text lives, the Kit files section with the rule on a change the project needs in a kit file, and the Regression section with the rule the owner chose. The other sections'), sentence);
});
