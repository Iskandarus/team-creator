import { TEMP, ghCalls, git, lines, linesAbove, mergedProject, releaseSource, runSetup, setupEnvironment, setupRecord, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { readTag } from '../../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { removeTempFolders } from '../../support.mjs';
import { forkKit, statusOf } from '../kit-check/named-kit.mjs';
import { BRANCH, LOCK, NO_SERVICE, UNIGNORE, forkSpec, markKit, namedSetup } from './support.mjs';

after(removeTempFolders);

const TEAM_RECORD = '.claude/autopilot-team.lock.json';
const PRE_PUSH = '.githooks/pre-push';

const branches = (repo) => git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n');
const prCreates = (fake) => ghCalls(fake.log).filter((call) => call.startsWith('pr create'));

/** Commits `paths` of `repo` on main as the owner would, and pushes main; answers the new main. */
function ownersCommit(repo, paths, message) {
  git(['add', '-A', '--', ...paths], repo);
  git(['commit', '-q', '-m', message], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return git(['rev-parse', 'main'], repo);
}

/** Ignores `path` in the project's own exclude file. */
function excludeInProject(repo, path) {
  mkdirSync(join(repo, '.git', 'info'), { recursive: true });
  appendFileSync(join(repo, '.git', 'info', 'exclude'), `\n${path}\n`);
}

const SETTINGS = '.claude/settings.local.json';
const SETTINGS_TEXT = '{"permissions":{"allow":["Bash(ls)"]}}\n';

const OWNERS_FILES = [
  ["(a) .claude/settings.local.json, ignored by the project's exclude file", SETTINGS, SETTINGS_TEXT, excludeInProject],
  [
    '(b) .claude/.env, ignored by a line the owner committed to .gitignore on main',
    '.claude/.env',
    'TOKEN=x\n',
    (repo, path) => {
      appendFileSync(join(repo, '.gitignore'), `\n${path}\n`);
      ownersCommit(repo, ['.gitignore'], 'Ignore the local environment');
    },
  ],
];

/** Sets up a project from a fork that ships UNIGNORE and `kitFiles`, with the owner's `file` holding `text` ignored by `ignore`; asserts the kit files reached the branch and the owner's file reached nothing. */
async function assertOwnersFileLeftOut({ file, text, ignore, kitFiles = {} }) {
  const kit = forkKit((tree) => markKit(tree, '', { unignore: true, files: kitFiles }));
  const project = mergedProject(forkSpec(kit));
  const { repo, origin } = project;
  ignore(repo, file);
  writeFileSync(join(repo, file), text);
  assert.equal(statusOf(repo), '');
  const fake = namedSetup();

  const result = await runSetup(repo, fake.env);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(git(['ls-tree', '-r', '--name-only', BRANCH, '--', UNIGNORE], repo), UNIGNORE);
  const onBranch = git(['ls-tree', '-r', '--name-only', BRANCH], repo).split('\n');
  for (const path of Object.keys(kitFiles)) assert.ok(onBranch.includes(path), `${path} is not on ${BRANCH}`);
  assert.ok(!onBranch.includes(file));
  assert.ok(!git(['--git-dir', origin, 'ls-tree', '-r', '--name-only', BRANCH], repo).split('\n').includes(file));
  assert.equal(git(['log', '--all', '--format=%H', '--', file], repo), '');
  assert.equal(git(['--git-dir', origin, 'log', '--all', '--format=%H', '--', file], repo), '');
  assert.equal(git(['ls-files', '--cached', '--', file], repo), '');
  assert.equal(readFileSync(join(repo, file), 'utf8'), text);
  return { repo, fake };
}

for (const [name, file, text, ignore] of OWNERS_FILES) {
  test(`TC-kit-commit-paths-01 a kit whose nested ignore file un-ignores the owner's ignored file sets up with that file neither staged, committed nor pushed: ${name}`, async () => {
    const { repo, fake } = await assertOwnersFileLeftOut({ file, text, ignore });

    assert.equal(git(['branch', '--show-current'], repo), 'main');
    assert.equal(statusOf(repo), '');
    assert.equal(prCreates(fake).length, 1, ghCalls(fake.log).join('\n'));
  });
}

test("TC-kit-commit-paths-04 a kit file whose name read as a pattern matches the owner's ignored file is committed, and the owner's file is neither staged, committed nor pushed", async () => {
  await assertOwnersFileLeftOut({ file: SETTINGS, text: SETTINGS_TEXT, ignore: excludeInProject, kitFiles: { '.claude/[s]ettings.local.json': '{}\n' } });
});

function kitFilesAt(source, tag) {
  const folder = mkdtempSync(join(TEMP, 'kit-tag-'));
  try {
    return readTag(source, tag, folder).kit;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

test('TC-kit-commit-paths-02 the kit commit holds exactly the lock, the kit files written or replaced and the seeds written, and the board commit only the configuration and the record', async () => {
  const source = releaseSource('v2');
  const files = kitFilesAt(source.url, 'v2');
  const project = mergedProject(specOf('go-cli'));
  const { repo } = project;
  git(['rm', '-q', '--', '.github/pull_request_template.md', '.mcp.json'], repo);
  mkdirSync(join(repo, '.githooks'), { recursive: true });
  writeFileSync(join(repo, PRE_PUSH), '#!/bin/sh\nexit 0\n');
  ownersCommit(repo, [PRE_PUSH], 'Drop the pull request template and the MCP file, and add a pre-push hook');
  const fake = setupEnvironment({}, NO_SERVICE);

  const result = await runSetup(repo, fake.env, ['--from', source.url]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  const out = lines(result.stdout);
  for (const line of [`installed v2: ${files.size} kit files written, 2 seeds written, 4 kept as the project's`, `replaced ${PRE_PUSH}`, 'seeded .github/pull_request_template.md', 'seeded .mcp.json']) assert.ok(out.includes(line), `${line}\n${result.stdout}`);
  const kitCommit = git(['diff', '--name-only', `${BRANCH}^`, BRANCH], repo).split('\n').sort();
  assert.deepEqual(kitCommit, [LOCK, ...files.keys(), '.github/pull_request_template.md', '.mcp.json'].sort());
  assert.deepEqual(git(['diff', '--name-only', 'main', `${BRANCH}^`], repo).split('\n').sort(), ['autopilot.config.json', TEAM_RECORD].sort());
  const tree = new Set(git(['ls-tree', '-r', '--name-only', BRANCH], repo).split('\n'));
  for (const path of Object.keys(JSON.parse(git(['show', `${BRANCH}:${LOCK}`], repo)).files)) assert.ok(tree.has(path), `${path} is not on ${BRANCH}`);
});

const ignoredStop = (path) => `The kit ships files this project's ignore rules ignore: ${path}; nothing of the kit was committed, and the owner stops ignoring them on main and runs the setup again; the branch ${BRANCH} was removed, and a second run installs the kit again`;

/** Sets up a project from `kit` whose owner committed the ignore line `rule` and the files `tracked` on main and pushed; asserts the setup stopped naming `path`, with the kit files `paths` listed above that line when they are more than 3, and left nothing behind. */
async function assertIgnoredStop({ kit, path, rule, tracked = {}, paths = [path] }) {
  const project = mergedProject(forkSpec(kit));
  const { repo, origin } = project;
  appendFileSync(join(repo, '.gitignore'), `\n${rule}\n`);
  for (const [file, text] of Object.entries(tracked)) {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), text);
  }
  const main = ownersCommit(repo, ['.gitignore', ...Object.keys(tracked)], `Ignore ${rule}`);
  const fake = namedSetup();

  const result = await runSetup(repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(lines(result.stderr).at(-1), ignoredStop(path));
  if (paths.length > 3) assert.deepEqual(linesAbove(result.stderr, paths.length), paths);
  assert.deepEqual(branches(repo), ['main']);
  assert.equal(git(['rev-parse', 'main'], repo), main);
  assert.equal(git(['--git-dir', origin, 'rev-parse', 'main'], repo), main);
  assert.equal(git(['--git-dir', origin, 'branch', '--list', BRANCH], repo), '');
  assert.deepEqual(prCreates(fake), []);
  for (const file of paths) assert.equal(existsSync(join(repo, file)), false, file);
  assert.equal(statusOf(repo), '');
  for (const [file, text] of Object.entries(tracked)) assert.equal(readFileSync(join(repo, file), 'utf8'), text);
  assert.equal('kit' in setupRecord(repo), false);
}

test("TC-kit-commit-paths-03 a kit file the project's ignore rules ignore stops the setup before the kit commit, naming the path, with the branch undone", async () => {
  await assertIgnoredStop({ kit: forkKit(), path: PRE_PUSH, rule: PRE_PUSH });
});

const GLOB_NAMED = 'docs/[x]notes.md';
const GLOB_NAMED_RULE = 'docs/\\[x\\]notes.md';
const globNamedKit = () => forkKit((tree) => markKit(tree, '', { files: { [GLOB_NAMED]: '# Notes\n' } }));

test('TC-kit-commit-paths-05 an ignored kit file whose name holds glob characters stops the setup with the line naming it, with the branch undone', async () => {
  await assertIgnoredStop({ kit: globNamedKit(), path: GLOB_NAMED, rule: GLOB_NAMED_RULE });
});

test('TC-kit-commit-paths-06 an ignored kit file whose name read as a pattern matches a file the project tracks stops the setup with the line naming it, with the branch undone', async () => {
  await assertIgnoredStop({ kit: globNamedKit(), path: GLOB_NAMED, rule: GLOB_NAMED_RULE, tracked: { 'docs/xnotes.md': '# Owner notes\n' } });
});

const EXTRA = ['docs/extra/a.md', 'docs/extra/b.md', 'docs/extra/c.md', 'docs/extra/d.md'];

test('TC-setup-path-lists-02 (d4) 4 kit files of a manifest kit the ignore rules ignore stop the setup with the line naming them in short and the full list above, with the branch undone', async () => {
  const kit = forkKit((tree) => markKit(tree, '', { files: Object.fromEntries(EXTRA.map((path) => [path, `${path}\n`])) }));

  await assertIgnoredStop({ kit, path: '4 files (docs/extra/a.md, docs/extra/b.md, docs/extra/c.md and 1 more)', paths: EXTRA, rule: 'docs/extra/' });
});
