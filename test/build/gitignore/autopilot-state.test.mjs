import { commonDir, git, removeTempFolders, runBuild, specOf, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { after, test } from 'node:test';
import { keptFindings } from '../../../compare/files/kept.mjs';
import { recordAt, sha256 } from '../../edit/support.mjs';
import { BRANCH, CLAUDE_LINES, GITIGNORE, STATE_LINE, UNCOMMITTED, branchExists, buildResult, built, onBranch, projectWith, proposed, textIn, useExcludesFile } from './support.mjs';

after(removeTempFolders);

const ONLY_STATE = `${STATE_LINE}\n`;
const LINES_SECTION = '### Lines added to `.gitignore`';

test('TC-ignore-autopilot-state-01 a project with no .gitignore gets one that ignores the autopilot state folder, and its lock leaves main clean after the merge', () => {
  const { repo } = projectWith();

  assert.deepEqual(built(repo).gitignoreAdded, [STATE_LINE]);
  assert.equal(textIn(repo), ONLY_STATE);
  assert.deepEqual(buildResult(repo).gitignore, { added: [STATE_LINE], hash: sha256(ONLY_STATE) });

  const result = proposed(repo);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(onBranch(repo), ONLY_STATE);
  const subject = git(['log', '--diff-filter=A', '--format=%s', `main..${BRANCH}`, '--', GITIGNORE], repo);
  assert.notEqual(subject, '');
  assert.doesNotMatch(subject, /\.claude/);
  const body = result.body();
  assert.ok(body.includes(`${LINES_SECTION}\n`), body);
  assert.ok(body.split(LINES_SECTION)[1].split('\n### ')[0].includes('- `.autopilot/`'), body);
  assert.ok(!body.includes('ignores `.claude/*`'), body);
  assert.deepEqual(keptFindings(repo, { branch: BRANCH }), []);

  git(['merge', '-q', '--ff-only', BRANCH], repo);
  mkdirSync(join(repo, '.autopilot'));
  writeFileSync(join(repo, '.autopilot', 'lock.json'), '{}');
  assert.equal(git(['status', '--porcelain'], repo), '');
});

const WITHOUT_LINE = [
  ['node_modules/\n', 'node_modules/\n.autopilot/\n', [STATE_LINE]],
  ['node_modules', 'node_modules\n.autopilot/\n', [STATE_LINE]],
  ['node_modules/\n.claude/*\n!.claude/skills/\n', `node_modules/\n.claude/*\n!.claude/skills/\n${[...CLAUDE_LINES, STATE_LINE].join('\n')}\n`, [...CLAUDE_LINES, STATE_LINE]],
];

for (const [given, text, added] of WITHOUT_LINE) {
  test(`TC-ignore-autopilot-state-02 a committed .gitignore ${JSON.stringify(given)} without the line gains it after any lines for .claude/`, () => {
    const { repo } = projectWith(given);

    assert.deepEqual(built(repo).gitignoreAdded, added);
    assert.equal(textIn(repo), text);

    const result = proposed(repo);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(onBranch(repo), text);
    assert.deepEqual(keptFindings(repo, { branch: BRANCH }), []);
  });
}

test('TC-ignore-autopilot-state-02 a committed .gitignore ".claude/\\n", where the lines for .claude/ are rolled back, gains only the line for the state folder, and propose refuses the ignored team files as before', () => {
  const { repo } = projectWith('.claude/\n');

  assert.deepEqual(built(repo).gitignoreAdded, [STATE_LINE]);
  assert.equal(textIn(repo), '.claude/\n.autopilot/\n');

  const result = proposed(repo);

  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /^Files at the paths the build wrote are the owner's, not the team's: /);
  assert.match(result.stderr, /\.claude\/autopilot-team\.lock\.json \(git ignores it\)/);
  assert.doesNotMatch(result.stderr, /\.gitignore \(/);
  assert.equal(branchExists(repo), false);
  assert.equal(textIn(repo), '.claude/\n.autopilot/\n');
});

for (const given of ['.autopilot/\n', '/.autopilot/\n', '.autopilot\n', 'node_modules/\n.autopilot/*\n']) {
  test(`TC-ignore-autopilot-state-03 a committed .gitignore ${JSON.stringify(given)} that already ignores the folder is left as it is`, () => {
    const { repo } = projectWith(given);

    assert.deepEqual(built(repo).gitignoreAdded, []);
    assert.equal(textIn(repo), given);
    assert.equal(buildResult(repo).gitignore, null);

    const result = proposed(repo);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(git(['diff', 'main', BRANCH, '--', GITIGNORE], repo), '');
  });
}

const ELSEWHERE = [
  ['.git/info/exclude', (repo) => {
    mkdirSync(join(commonDir(repo), 'info'), { recursive: true });
    appendFileSync(join(commonDir(repo), 'info', 'exclude'), ONLY_STATE);
  }],
  ['the excludes file, a file named .gitignore outside the project', (repo) => useExcludesFile(repo, ONLY_STATE, GITIGNORE)],
  ['the excludes file, a file named .gitignore outside the project that its config names by a relative path', (repo) => {
    const file = useExcludesFile(repo, ONLY_STATE, GITIGNORE);
    git(['config', 'core.excludesFile', relative(repo, file).split(sep).join('/')], repo);
  }],
];

for (const [where, ignore] of ELSEWHERE) {
  test(`TC-ignore-autopilot-state-03 a project that ignores the folder only in ${where} still gets a .gitignore that names it`, () => {
    const { repo } = projectWith();
    ignore(repo);

    assert.deepEqual(built(repo).gitignoreAdded, [STATE_LINE]);
    assert.equal(textIn(repo), ONLY_STATE);
    assert.deepEqual(buildResult(repo).gitignore, { added: [STATE_LINE], hash: sha256(ONLY_STATE) });

    const result = proposed(repo);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(onBranch(repo), ONLY_STATE);
  });
}

test('TC-ignore-autopilot-state-03 a git check-ignore that fails stops the build instead of reading as not ignored', (t) => {
  const { repo } = projectWith();
  try {
    symlinkSync(tempFolder('state-'), join(repo, '.autopilot'), 'dir');
  } catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES') return t.skip('the OS refuses a symlink');
    throw error;
  }

  const result = runBuild(specOf('go-cli'), repo);

  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /git check-ignore failed: fatal: pathspec '\.autopilot\/lock\.json' is beyond a symbolic link/);
  assert.equal(existsSync(join(repo, GITIGNORE)), false);
});

test('TC-ignore-autopilot-state-04 a .gitignore the owner changed after the build is theirs, and nothing is committed', () => {
  const { repo } = projectWith();
  built(repo);
  appendFileSync(join(repo, GITIGNORE), 'dist/\n');

  const result = proposed(repo);

  assert.equal(result.status, 1, result.stdout);
  assert.equal(result.stderr.trim(), UNCOMMITTED);
  assert.equal(branchExists(repo), false);
  assert.equal(textIn(repo), `${ONLY_STATE}dist/\n`);
});

test('TC-ignore-autopilot-state-04 a second build over the untouched .gitignore keeps the line once and its hash, and the record holds no hash for it', () => {
  const { repo } = projectWith();
  built(repo);
  const { hash } = buildResult(repo).gitignore;

  assert.deepEqual(built(repo).gitignoreAdded, [STATE_LINE]);
  assert.equal(textIn(repo), ONLY_STATE);
  assert.equal(buildResult(repo).gitignore.hash, hash);

  const result = proposed(repo);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(onBranch(repo), ONLY_STATE);
  assert.equal(Object.hasOwn(recordAt(repo, BRANCH).files, GITIGNORE), false);
});

test('TC-ignore-autopilot-state-04 a .gitignore the owner deleted after the build is not proposed, and the body lists no line for it', () => {
  const { repo } = projectWith();
  built(repo);
  rmSync(join(repo, GITIGNORE));

  const result = proposed(repo);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(onBranch(repo), null);
  assert.ok(!result.body().includes('Lines added to `.gitignore`'), result.body());
});
