import { TEMP, commonDir, git, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { BRANCH, GITIGNORE, UNCOMMITTED, branchExists, built, projectWith, proposed, textIn } from './support.mjs';

after(removeTempFolders);

const OWNER_CHANGES = [
  ['(a) a committed .gitignore with an uncommitted line of the owner', 'node_modules/\nowner-uncommitted/\n', () => {
    const { repo } = projectWith('node_modules/\n');
    appendFileSync(join(repo, GITIGNORE), 'owner-uncommitted/\n');
    return repo;
  }],
  ['(b) an untracked .gitignore the owner wrote', 'owner-untracked/\n', () => {
    const { repo } = projectWith();
    writeFileSync(join(repo, GITIGNORE), 'owner-untracked/\n');
    return repo;
  }],
  ['(c) a committed .gitignore that ignores .claude/* with an uncommitted line of the owner', '.claude/*\nowner-uncommitted/\n', () => {
    const { repo } = projectWith('.claude/*\n');
    appendFileSync(join(repo, GITIGNORE), 'owner-uncommitted/\n');
    return repo;
  }],
];

for (const [given, text, project] of OWNER_CHANGES) {
  test(`TC-ignore-autopilot-state-07 ${given} gains no line, and nothing is proposed`, () => {
    const repo = project();

    assert.deepEqual(built(repo).gitignoreAdded, []);
    assert.equal(textIn(repo), text);

    const result = proposed(repo);

    assert.equal(result.status, 1, result.stdout);
    assert.equal(result.stderr.trim(), UNCOMMITTED);
    assert.equal(branchExists(repo), false);
  });
}

const MINE = '.claude/agents/mine.md';

const refusalOf = (...paths) => `Uncommitted changes that are not the team's: ${paths.join(', ')}. Commit or remove them first; nothing was committed.`;

const keepOut = (...paths) => ` Git ignored ${paths.join(', ')} before the build's lines in .gitignore; to keep them out of git, name them in .git/info/exclude and propose again.`;

function write(repo, path, text = 'private\n') {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

/** Asserts propose refuses `repo` with `text` alone, commits nothing and leaves no folder behind. */
function assertRefused(repo, text) {
  const result = proposed(repo);
  assert.equal(result.status, 1, result.stdout);
  assert.equal(result.stderr.trim(), text);
  assert.equal(branchExists(repo), false);
  assert.deepEqual(readdirSync(TEMP).filter((name) => name.startsWith('creator-ignores-')), []);
}

test("TC-rules-folder-visible-05 propose names the way to keep a private agent the build's line shows out of git, and goes through once the owner took it", () => {
  const { repo } = projectWith('.claude/*\n');
  write(repo, MINE);
  built(repo);

  assertRefused(repo, `${refusalOf(MINE)}${keepOut(MINE)}`);

  const ignores = textIn(repo);
  mkdirSync(join(commonDir(repo), 'info'), { recursive: true });
  appendFileSync(join(commonDir(repo), 'info', 'exclude'), `${MINE}\n`);
  const result = proposed(repo);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(['ls-tree', '-r', '--name-only', BRANCH, '--', MINE], repo), '');
  assert.ok(!result.body().includes('mine.md'), result.body());
  assert.equal(readFileSync(join(repo, MINE), 'utf8'), 'private\n');
  assert.equal(git(['show', `${BRANCH}:${GITIGNORE}`], repo), ignores.trim());
});

const ADVISED = [
  ['only the files git ignored are named beside another uncommitted one', '.claude/*\n', [MINE, 'notes.txt'], [MINE]],
  ['a folder of the owner deeper there, and a file the line of the kit shows after the build', '.claude/*\n', ['.claude/agents/own/deep.md', '.claude/rules/later.md'], ['.claude/agents/own/deep.md', '.claude/rules/later.md']],
];

for (const [label, given, files, shown] of ADVISED) {
  test(`TC-rules-folder-visible-05 ${label}`, () => {
    const { repo } = projectWith(given);
    built(repo);
    for (const path of files) write(repo, path);

    assertRefused(repo, `${refusalOf(...files)}${keepOut(...shown)}`);
  });
}

const AS_BEFORE = [
  ['an uncommitted file outside the folders of the lines', '.claude/*\n', {}, 'notes.txt'],
  ['an agent in a folder git never ignored, beside an ignored settings file', '.claude/settings.json\n', {}, MINE],
  ['an agent in a folder another .gitignore of the project let git see already', '.claude/*\n', { '.claude/.gitignore': '!agents/\n' }, MINE],
];

for (const [label, given, tracked, path] of AS_BEFORE) {
  test(`TC-rules-folder-visible-05 the text stays byte for byte for ${label}`, () => {
    const { repo } = projectWith(given);
    for (const [file, text] of Object.entries(tracked)) {
      write(repo, file, text);
      git(['add', '-f', file], repo);
      git(['commit', '-q', '-m', 'Share an ignore file'], repo);
    }
    write(repo, path);
    assert.equal(built(repo).gitignoreAdded.includes('!.claude/agents/'), true);

    assertRefused(repo, refusalOf(path));
  });
}
