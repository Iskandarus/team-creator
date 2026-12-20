import { git, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { CLAUDE_LINES, RULES_LINE, SKILLS_LINE, STATE_LINE, built, projectWith, proposed, textIn } from '../../build/gitignore/support.mjs';
import { PINNED_TAG } from '../kit-check/support.mjs';
import { commitIgnores, ownersSetup } from '../kit-pin/support.mjs';
import { BRANCH, LOCK, onBranch } from '../named-kit/support.mjs';
import { lines, releaseSource, runSetup } from '../support.mjs';

after(removeTempFolders);

const SKILLS_SEEN = 'node_modules/\n.claude/*\n!.claude/skills/\n';
const RULES_FILE = '.claude/rules/autopilot-kit.md';
const SKILL_FILE = '.claude/skills/autopilot/SKILL.md';

let source;
before(() => {
  source = releaseSource(PINNED_TAG);
});

const withLines = (text, added) => `${text}${added.map((line) => `${line}\n`).join('')}`;

/** A project that committed `ignores` as its .gitignore, after the build, the propose step and the owner's merge of the team. */
function mergedWith(ignores) {
  const project = projectWith(ignores);
  const { repo } = project;
  git(['push', '-q', 'origin', 'main'], repo);
  built(repo);
  const result = proposed(repo);
  assert.equal(result.status, 0, result.stderr);
  git(['merge', '-q', '--ff-only', 'creator/build-team'], repo);
  git(['branch', '-q', '-D', 'creator/build-team'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return project;
}

const EXAMPLES = [
  { label: '.claude/* with the skills visible', ignores: SKILLS_SEEN, added: [...CLAUDE_LINES, RULES_LINE, STATE_LINE] },
  { label: '.claude/* alone', ignores: '.claude/*\n', added: [...CLAUDE_LINES, RULES_LINE, SKILLS_LINE, STATE_LINE] },
];

for (const { label, ignores, added } of EXAMPLES) {
  test(`TC-rules-folder-visible-02 the setup installs the kit in a project that ignores ${label}`, async () => {
    const { repo } = mergedWith(ignores);
    const fake = ownersSetup(source);

    const result = await runSetup(repo, fake.env);

    assert.equal(result.status, 0, result.stderr);
    const { files } = JSON.parse(onBranch(repo, LOCK));
    for (const path of [RULES_FILE, SKILL_FILE]) {
      assert.ok(onBranch(repo, path).length > 0, path);
      assert.ok(path in files, path);
    }
    assert.equal(git(['diff', '--name-only', 'main', BRANCH, '--', '.gitignore'], repo), '');
    assert.equal(textIn(repo), withLines(ignores, added));
    assert.equal(fake.model().pulls.length, 1);
    assert.equal(git(['branch', '--show-current'], repo), 'main');
    assert.equal(git(['status', '--porcelain'], repo), '');
  });
}

test('TC-rules-folder-visible-02 the setup stops when the owner took the line of the rules folder out on main', async () => {
  const { repo } = mergedWith(SKILLS_SEEN);
  commitIgnores(repo, withLines(SKILLS_SEEN, [...CLAUDE_LINES, STATE_LINE]));

  const result = await runSetup(repo, ownersSetup(source).env);

  assert.equal(result.status, 1, result.stdout);
  assert.equal(lines(result.stderr).at(-1), `The kit ships files this project's ignore rules ignore: ${RULES_FILE}; nothing of the kit was committed, and the owner stops ignoring them on main and runs the setup again; the branch ${BRANCH} was removed, and a second run installs the kit again`);
});
