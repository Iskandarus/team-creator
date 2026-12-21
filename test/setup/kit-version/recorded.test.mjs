import { OWNERS_KIT, addVersion, buildAt, copyOf, relayTree, teamOnVersion } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CLONE, git, removeTempFolders, sectionOf, specOf } from '../../support.mjs';
import { TEAM_RECORD, editSpec, recordAt, runRead } from '../../edit/support.mjs';
import { TEMPLATE_SEEDS, TEST_CASES } from '../kit-check/named-kit.mjs';
import { BRANCH, LOCK, namedSetup, onBranch } from '../named-kit/support.mjs';
import { runSetup } from '../support.mjs';

after(removeTempFolders);

const TEAM = 'docs/workflow/team.md';
const RELAY_DOC = 'docs/workflow/autopilot/relay.md';
const KIT_FILES = [...TEMPLATE_SEEDS, TEST_CASES, '.gitignore', RELAY_DOC];

let made;

/** The team of TC-kit-describes-itself-01 merged on v15, and then v16, which has the relay again, in the same stand-in. */
function teamOnce() {
  if (made) return made;
  made = teamOnVersion();
  addVersion(made.kit, 'v16', relayTree());
  return made;
}

const versionOf = (kit, tag) => ({ source: OWNERS_KIT, tag, commit: kit.commits[tag] });

const recordIn = (repo) => JSON.parse(readFileSync(join(repo, TEAM_RECORD), 'utf8'));

const writeLock = (repo, version) => writeFileSync(join(repo, LOCK), `${JSON.stringify({ ...version, files: {} }, null, 2)}\n`);

const commitAll = (repo, message) => {
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', message], repo);
};

/** Commits the record of `repo` without its version of the kit and, when `lock` is given, a lock of the owner's kit at that version. */
function olderProject(repo, lock) {
  const { kit, ...record } = recordAt(repo, 'main');
  writeFileSync(join(repo, TEAM_RECORD), `${JSON.stringify(record, null, 2)}\n`);
  if (lock) writeLock(repo, lock);
  commitAll(repo, 'Hold the team of an earlier creator');
}

const webSpec = () => {
  const base = specOf('go-cli');
  return { ...base, roles: editSpec(base).roles };
};

test('TC-kit-describes-itself-03 the setup installs the version the team was written for, which the record and the pull request name', async () => {
  const team = teamOnce();
  const project = copyOf(team);
  const fake = namedSetup({ standIn: team.kit.url });

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 0, result.stderr);
  const lock = JSON.parse(onBranch(project.repo, LOCK));
  assert.deepEqual([lock.tag, lock.commit], ['v15', team.kit.commits.v15]);
  const record = recordAt(project.repo, 'main');
  assert.deepEqual(record.kit, versionOf(team.kit, 'v15'));
  assert.equal(record.spec.kit, undefined);
  assert.ok(sectionOf(team.body, 'The kit').split('\n').includes(`- The team is written for the kit \`${OWNERS_KIT}\` at \`v15\`, the commit \`${team.kit.commits.v15}\`, and the setup installs that version.`), team.body);
  assert.equal(git(['branch', '--list', BRANCH, '--format=%(refname:short)'], project.repo), BRANCH);
});

test('TC-kit-describes-itself-03 an edit that adds a role keeps the version and changes no file for the kit', () => {
  const team = teamOnce();
  const { repo } = copyOf(team);
  const before = readFileSync(join(repo, TEAM), 'utf8');

  const edited = buildAt(repo, webSpec(), team.kit.url);

  assert.equal(edited.status, 0, edited.stderr);
  const answer = JSON.parse(edited.stdout);
  assert.equal(answer.mode, 'edit');
  assert.deepEqual(recordIn(repo).kit, versionOf(team.kit, 'v15'));
  assert.equal(git(['status', '--porcelain', '--', ...KIT_FILES], repo), '');
  assert.equal(existsSync(join(repo, RELAY_DOC)), false);
  assert.equal(sectionOf(readFileSync(join(repo, TEAM), 'utf8'), 'What else the kit has'), sectionOf(before, 'What else the kit has'));
});

test('TC-kit-describes-itself-03 an edit that names the tag v16 moves the team to it, and the relay it has again', () => {
  const team = teamOnce();
  const { repo } = copyOf(team);

  const edited = buildAt(repo, { ...specOf('go-cli'), kit: { source: OWNERS_KIT, ref: 'v16' } }, team.kit.url);

  assert.equal(edited.status, 0, edited.stderr);
  assert.deepEqual(recordIn(repo).kit, versionOf(team.kit, 'v16'));
  assert.ok(existsSync(join(repo, RELAY_DOC)));
});

const OLDER = {
  "the project's lock names the owner's kit at v15, so the edit records v15": [(kit) => versionOf(kit, 'v15'), 'v15'],
  'there is no lock, so the edit records the newest': [() => undefined, 'v16'],
};

for (const [example, [lockOf, tag]] of Object.entries(OLDER)) {
  test(`TC-kit-describes-itself-03 an edit of a record with no version: ${example}`, () => {
    const team = teamOnce();
    const { repo } = copyOf(team);
    olderProject(repo, lockOf(team.kit));

    const edited = buildAt(repo, specOf('go-cli'), team.kit.url);

    assert.equal(edited.status, 0, edited.stderr);
    assert.deepEqual(recordIn(repo).kit, versionOf(team.kit, tag));
  });
}

test('TC-kit-describes-itself-03 with the lock on a newer version the read answers both, an edit keeps the recorded one, and the guide has the owner asked', () => {
  const team = teamOnce();
  const { repo } = copyOf(team);
  writeLock(repo, versionOf(team.kit, 'v16'));
  commitAll(repo, 'Install the kit');

  const read = runRead(repo);
  const edited = buildAt(repo, webSpec(), team.kit.url);

  assert.equal(read.status, 0, read.stderr);
  assert.deepEqual(JSON.parse(read.stdout).kitVersion, { recorded: 'v15', installed: 'v16' });
  assert.equal(edited.status, 0, edited.stderr);
  assert.deepEqual(recordIn(repo).kit, versionOf(team.kit, 'v15'));
  const guide = readFileSync(join(CLONE, 'guide.md'), 'utf8');
  assert.ok(guide.includes('the creator tells the owner of the newer installed kit and asks whether to move the team to it'), 'guide.md');
});
