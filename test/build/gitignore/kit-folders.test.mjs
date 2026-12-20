import { git, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { keptFindings } from '../../../compare/files/kept.mjs';
import { buildAway, exampleProfile, exampleSpec } from '../example-kits/support.mjs';
import { exampleKit } from '../example-kits/fixtures.mjs';
import { BRANCH, CLAUDE_LINES, RULES_LINE, SKILLS_LINE, STATE_LINE, built, onBranch, projectWith, proposed, textIn } from './support.mjs';

after(removeTempFolders);

const IGNORES_CLAUDE = 'node_modules/\n.claude/*\n!.claude/skills/\n';
const RULES_FILE = '.claude/rules/autopilot-kit.md';
const SKILL_FILE = '.claude/skills/autopilot/SKILL.md';
const RULES_REASON = '`!.claude/rules/` lets git see the files of the kit there, which the setup installs.';
const BOTH_REASON = '`!.claude/rules/` and `!.claude/skills/` let git see the files of the kit there, which the setup installs.';
const KIT_LINES = [RULES_LINE, SKILLS_LINE];

/** The exit code of `git check-ignore -q` for `path`: 0 when git ignores it, 1 when it does not. */
const checkIgnore = (repo, path) => spawnSync('git', ['check-ignore', '-q', path], { cwd: repo }).status;

const addedSection = (body) => body.split('### Lines added to `.gitignore`\n')[1].split('\n### ')[0];

const withLines = (text, lines) => `${text}${lines.map((line) => `${line}\n`).join('')}`;

const ADDS = [
  { label: '.claude/* with the skills visible', given: IGNORES_CLAUDE, added: [...CLAUDE_LINES, RULES_LINE, STATE_LINE], reason: RULES_REASON, team: true },
  { label: 'the three lines of the team there already', given: withLines(IGNORES_CLAUDE, CLAUDE_LINES), added: [RULES_LINE, STATE_LINE], reason: RULES_REASON, team: false },
  { label: '.claude/* alone', given: '.claude/*\n', added: [...CLAUDE_LINES, RULES_LINE, SKILLS_LINE, STATE_LINE], reason: BOTH_REASON, team: true },
];

for (const { label, given, added, reason, team } of ADDS) {
  test(`TC-rules-folder-visible-01 the team on the default kit lets git see the kit's files under .claude/: ${label}`, () => {
    const { repo } = projectWith(given);

    assert.deepEqual(built(repo).gitignoreAdded, added);
    assert.equal(textIn(repo), withLines(given, added));
    for (const path of [RULES_FILE, SKILL_FILE]) assert.equal(checkIgnore(repo, path), 1, path);

    const result = proposed(repo);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(onBranch(repo), withLines(given, added));
    const section = addedSection(result.body());
    assert.ok(section.includes(reason), section);
    assert.equal(section.includes("let git see the team's files there"), team, section);
    for (const line of added) assert.ok(section.includes(`\n- \`${line}\``), line);
    assert.deepEqual(keptFindings(repo, { branch: BRANCH }), []);
  });
}

const ADDS_NONE = [
  { label: 'nothing under .claude/ is ignored', given: 'node_modules/\n', added: [STATE_LINE] },
  { label: 'the line is there already', given: withLines(IGNORES_CLAUDE, [RULES_LINE]), added: [...CLAUDE_LINES, STATE_LINE] },
  { label: '.claude/ is ignored whole, where no line can help', given: '.claude/\n', added: [STATE_LINE] },
];

for (const { label, given, added } of ADDS_NONE) {
  test(`TC-rules-folder-visible-01 no new line for the kit's files: ${label}`, () => {
    const { repo } = projectWith(given);

    assert.deepEqual(built(repo).gitignoreAdded, added);
    assert.equal(textIn(repo), withLines(given, added));
  });
}

test("TC-rules-folder-visible-01 no new line for the kit's files: a team on the ccpm kit", () => {
  const { repo } = projectWith('.claude/*\n');
  const { status, stdout, stderr } = buildAway(repo, exampleSpec(exampleProfile('ccpm', exampleKit('ccpm'))));

  assert.equal(status, 0, stderr);
  const { gitignoreAdded } = JSON.parse(stdout);
  assert.deepEqual(gitignoreAdded.slice(0, 3), CLAUDE_LINES);
  assert.deepEqual(gitignoreAdded.filter((line) => KIT_LINES.includes(line)), []);
});

test('TC-rules-folder-visible-03 a private file of the owner in the folder keeps the line out, and no step shows the file to git', () => {
  const { repo } = projectWith(IGNORES_CLAUDE);
  const file = join(repo, '.claude', 'rules', 'mine.md');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, '# Mine\n');

  assert.deepEqual(built(repo).gitignoreAdded, [...CLAUDE_LINES, STATE_LINE]);
  assert.equal(checkIgnore(repo, '.claude/rules/mine.md'), 0);

  const result = proposed(repo);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(git(['ls-tree', '-r', '--name-only', BRANCH, '--', '.claude/rules'], repo), '');
  assert.ok(existsSync(file));
  assert.equal(readFileSync(file, 'utf8'), '# Mine\n');
});
