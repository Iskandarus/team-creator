import { commonDir, git, removeTempFolders, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { keptFindings } from '../../../compare/files/kept.mjs';
import { BRANCH, CLAUDE_LINES, FALLBACK, GITIGNORE, RULES_LINE, STATE_LINE, assertUntouched, branchExists, buildResult, built, onBranch, outsideFile, projectHardLinked, projectLinkedTo, projectWith, proposed, symlinksRefused, textIn } from './support.mjs';

after(removeTempFolders);

const IGNORES_CLAUDE = '.claude/*\n';
const IGNORES_MODULES = 'node_modules/\n';
const LINES_SECTION = '### Lines added to `.gitignore`';
const REFUSED = symlinksRefused();
const testNamed = (title, symbolic = true) => (symbolic && REFUSED ? `${title}${FALLBACK}` : title);

function excludeClaude(repo) {
  mkdirSync(join(commonDir(repo), 'info'), { recursive: true });
  appendFileSync(join(commonDir(repo), 'info', 'exclude'), IGNORES_CLAUDE);
}

/** A project whose committed .gitignore is a hard link to an outside file holding `text`, and the check that both names still share it untouched. */
function hardLinked(text) {
  const project = projectHardLinked(text);
  const stillLinked = () => {
    assert.equal(lstatSync(join(project.repo, GITIGNORE)).nlink, 2);
    assert.equal(textIn(project.repo), text);
    assertUntouched(project.outside, text);
  };
  return { ...project, stillLinked };
}

/** A project whose .gitignore is committed as a symbolic link to an outside file holding `text`, or to a missing one; a hard link where the machine refuses a symbolic one. */
function symlinked(text, { dangling = false } = {}) {
  if (REFUSED) return hardLinked(text);
  const outside = dangling ? outsideFile() : outsideFile(text);
  const project = projectLinkedTo(outside);
  const entry = join(project.repo, GITIGNORE);
  const target = readlinkSync(entry);
  const stillLinked = () => {
    assert.equal(lstatSync(entry).isSymbolicLink(), true);
    assert.equal(readlinkSync(entry), target);
    if (dangling) assert.equal(existsSync(outside), false);
    else assertUntouched(outside, text);
  };
  return { ...project, outside, stillLinked };
}

function builtWithNoLine(repo) {
  assert.deepEqual(built(repo).gitignoreAdded, []);
  assert.equal(buildResult(repo).gitignore, null);
}

const PLAIN = [
  ['no .gitignore', undefined, [STATE_LINE], `${STATE_LINE}\n`],
  ['a committed .gitignore that ignores .claude/*', 'node_modules/\n.claude/*\n!.claude/skills/\n', [...CLAUDE_LINES, RULES_LINE, STATE_LINE], `node_modules/\n.claude/*\n!.claude/skills/\n${[...CLAUDE_LINES, RULES_LINE, STATE_LINE].join('\n')}\n`],
];

for (const [given, text, added, after] of PLAIN) {
  test(`TC-gitignore-link-guard-01 ${given}, a plain file or none, gains the lines as today and they are committed`, () => {
    const { repo } = projectWith(text);
    if (text !== undefined) assert.equal(lstatSync(join(repo, GITIGNORE)).nlink, 1);

    assert.deepEqual(built(repo).gitignoreAdded, added);
    assert.equal(textIn(repo), after);

    const result = proposed(repo);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(onBranch(repo), after);
    assert.deepEqual(keptFindings(repo, { branch: BRANCH }), []);
  });
}

const LINKED = [
  ['a symbolic link committed as a link to an outside .claude/*, with .claude/* in .git/info/exclude', () => symlinked(IGNORES_CLAUDE), true, true],
  ['a symbolic link committed as a link to a missing outside file, with .claude/* in .git/info/exclude', () => symlinked(IGNORES_CLAUDE, { dangling: true }), true, true],
  ['a hard link to an outside .claude/*, nothing in exclude', () => hardLinked(IGNORES_CLAUDE), false, false],
];

for (const [given, make, exclude, symbolic] of LINKED) {
  test(testNamed(`TC-gitignore-link-guard-02 ${given}: the build adds no line and writes nothing through the link`, symbolic), () => {
    const { repo, stillLinked } = make();
    if (exclude) excludeClaude(repo);

    builtWithNoLine(repo);
    stillLinked();
  });
}

for (const [given, make, exclude, symbolic] of [LINKED[0], LINKED[2]]) {
  test(testNamed(`TC-gitignore-link-guard-03 ${given}: propose refuses the team files git ignores and leaves the outside file as it was`, symbolic), () => {
    const { repo, stillLinked } = make();
    if (exclude) excludeClaude(repo);
    built(repo);

    const result = proposed(repo);

    assert.equal(result.status, 1, result.stdout);
    assert.ok(result.stderr.startsWith("Files at the paths the build wrote are the owner's, not the team's: "), result.stderr);
    assert.ok(result.stderr.includes('.claude/agents/core.md (git ignores it)'), result.stderr);
    assert.ok(result.stderr.includes('.claude/autopilot-team.lock.json (git ignores it)'), result.stderr);
    assert.ok(!result.stderr.includes('.gitignore ('), result.stderr);
    assert.ok(!result.stderr.includes('Uncommitted changes'), result.stderr);
    assert.equal(branchExists(repo), false);
    stillLinked();
  });
}

const FOLDERS = [
  ['a plain folder in the project', (entry) => {
    mkdirSync(entry);
    writeFileSync(join(entry, 'keep'), 'x\n');
    return () => assert.equal(lstatSync(entry).isDirectory(), true);
  }],
  ['a directory link to an outside folder', (entry) => {
    const outside = tempFolder('outside-');
    writeFileSync(join(outside, 'keep'), 'x\n');
    symlinkSync(outside, entry, 'junction');
    const target = readlinkSync(entry);
    return () => {
      assert.equal(lstatSync(entry).isSymbolicLink(), true);
      assert.equal(readlinkSync(entry), target);
      assert.deepEqual(readdirSync(outside), ['keep']);
    };
  }],
];

for (const [given, make] of FOLDERS) {
  test(`TC-gitignore-link-guard-04 a .gitignore that is ${given} gets no line and keeps what it holds`, () => {
    const { repo } = projectWith();
    const entry = join(repo, GITIGNORE);
    const stillThere = make(entry);

    builtWithNoLine(repo);
    assert.deepEqual(readdirSync(entry), ['keep']);
    assert.equal(readFileSync(join(entry, 'keep'), 'utf8'), 'x\n');
    stillThere();
  });
}

test(testNamed('TC-gitignore-link-guard-05 a .gitignore committed as a symbolic link to an outside node_modules/, nothing in exclude, gets no line and the team is proposed without it'), () => {
  const { repo, stillLinked } = symlinked(IGNORES_MODULES);

  assert.deepEqual(built(repo).gitignoreAdded, []);

  const result = proposed(repo);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(['diff', 'main', BRANCH, '--', GITIGNORE], repo), '');
  assert.notEqual(result.body(), '');
  assert.ok(!result.body().includes(LINES_SECTION), result.body());
  assert.ok(git(['ls-tree', '-r', '--name-only', BRANCH], repo).split('\n').includes('.claude/agents/core.md'));
  assert.deepEqual(keptFindings(repo, { branch: BRANCH }), []);
  stillLinked();
});
