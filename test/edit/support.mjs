// A team the creator built and the owner merged, the edits a project makes to it, the edit spec of the cases, and the edit's pull request as the stand-in gh keeps it.

import { TEMP, commonDir, git, runBuild, runPropose, sectionOf, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergedProject, setupEnvironment } from '../setup/support.mjs';

export { TEMP, git, mergedProject, runBuild, runPropose, setupEnvironment, specOf };

export const TEAM_RECORD = '.claude/autopilot-team.lock.json';
export const EDIT_BRANCH = 'creator/edit-team';
export const VENDOR_RULE = '- **Never edit vendor/.** It is synced from upstream.';
const KIT_FILES = 'Kit files';
const READ = fileURLToPath(new URL('../../edit/read.mjs', import.meta.url));

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The bytes of `path` at `ref`, or null when the ref holds no such file. */
export function shown(repo, ref, path) {
  try {
    return execFileSync('git', ['show', `${ref}:${path}`], { cwd: repo, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

export const recordAt = (repo, ref) => JSON.parse(shown(repo, ref, TEAM_RECORD).toString('utf8'));

/** The go-cli spec with a role web on web/ and a rule section Releases, as the owner's new answers give it. */
export function editSpec(base = specOf('go-cli')) {
  const web = { folders: ['web/'], title: 'web engineer', description: 'Works in web/ on the report page', duties: 'the report page and its tests', reason: 'the report page is a stack of its own beside the Go code' };
  return { ...base, roles: { ...base.roles, web }, rules: [...base.rules, { title: 'Releases', bullets: ['A release is a tag v<major>.<minor>.<patch> on main.'] }] };
}

/** Commits the two edits of a project: a rule appended to CLAUDE.md and the model of core changed. */
export function commitProjectEdits(repo) {
  writeFileSync(join(repo, 'CLAUDE.md'), `${readFileSync(join(repo, 'CLAUDE.md'), 'utf8')}${VENDOR_RULE}\n`);
  const agent = join(repo, '.claude', 'agents', 'core.md');
  const text = readFileSync(agent, 'utf8');
  if (!text.includes('model: sonnet')) throw new Error('the agent core has no model: sonnet line');
  writeFileSync(agent, text.replace('model: sonnet', 'model: opus'));
  git(['commit', '-q', '-am', 'Keep vendor/ as upstream has it and run core on opus'], repo);
}

/** Commits the creator's record of `repo` with the hash of `text` for `path`, and every other change of a tracked file with it. */
export function commitRecordHash(repo, path, text) {
  const record = recordAt(repo, 'main');
  record.files[path] = sha256(text);
  writeFileSync(join(repo, TEAM_RECORD), `${JSON.stringify(record, null, 2)}\n`);
  git(['commit', '-q', '-am', 'Hold the team of an earlier creator'], repo);
}

/** A merged team whose CLAUDE.md and its hash in the record are those of a creator that wrote no section on kit files. */
export function teamOfEarlierCreator() {
  const { repo } = mergedProject(specOf('go-cli'));
  const file = join(repo, 'CLAUDE.md');
  const text = readFileSync(file, 'utf8');
  const section = sectionOf(text, KIT_FILES);
  assert.notEqual(section, '', 'the built team has the section');
  const earlier = text.replace(`${section}\n`, '');
  assert.ok(!earlier.includes(KIT_FILES));
  writeFileSync(file, earlier);
  commitRecordHash(repo, 'CLAUDE.md', earlier);
  return { repo, file, section, earlier };
}

/** Builds `spec` on the project and proposes it with a stand-in gh that keeps each pull request it opens. */
export function buildAndPropose(repo, spec) {
  const built = runBuild(spec, repo);
  const fake = setupEnvironment();
  const proposed = runPropose(repo, fake.env);
  return { built, proposed, pulls: () => fake.model().pulls ?? [], calls: () => (fake.log ? readLog(fake.log) : []) };
}

function readLog(file) {
  try {
    return readFileSync(file, 'utf8').split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

export const runRead = (repo) => spawnSync(process.execPath, [READ, '--target', repo], { cwd: repo, encoding: 'utf8' });

/** The paths of the top-level bullets of the section `### heading` of a pull request body. */
export function bulletsUnder(body, heading) {
  const start = body.indexOf(`### ${heading}\n`);
  if (start === -1) return null;
  const rest = body.slice(start).split('\n').slice(1);
  const end = rest.findIndex((line) => /^#{2,3} /.test(line) || line.startsWith('<details>'));
  return (end === -1 ? rest : rest.slice(0, end)).map((line) => /^- `([^`]+)`/.exec(line)?.[1]).filter(Boolean);
}

/** The text of the section `### heading` of a pull request body. */
export function sectionText(body, heading) {
  const start = body.indexOf(`### ${heading}\n`);
  if (start === -1) return '';
  const next = body.slice(start + 4).search(/\n#{2,3} /);
  return next === -1 ? body.slice(start) : body.slice(start, start + 4 + next);
}

export const buildRecord = (repo) => JSON.parse(readFileSync(join(commonDir(repo), 'autopilot', 'creator', 'build-result.json'), 'utf8'));

export const branches = (repo) => git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n').sort();
