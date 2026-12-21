import { git, pinnedKitEnvironment, removeTempFolders, runBuild, specOf } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { CLAUDE_LINES, RULES_LINE, STATE_LINE, projectWith, textIn } from '../support.mjs';

after(removeTempFolders);

const IGNORES_CLAUDE = '.claude/*\n';
const IGNORES_NOTHING_THERE = 'node_modules/\n';
const ALL_BUT_SKILLS = [...CLAUDE_LINES, RULES_LINE, STATE_LINE];
const PRIVATE = '.claude/skills/private';
const HOOK = pathToFileURL(join(import.meta.dirname, 'unreadable-hook.mjs')).href;

/** A submodule of the project at `path`, its folder empty as a clone without its submodules leaves it. */
function submoduleAt(repo, path) {
  mkdirSync(join(repo, path), { recursive: true });
  git(['update-index', '--add', '--cacheinfo', `160000,${git(['rev-parse', 'main'], repo)},${path}`], repo);
  git(['commit', '-q', '-m', 'Add a submodule'], repo);
}

/** A private folder of the owner in the skills folder, and the environment of a build that fails to read it with `code`. */
function unreadable(repo, code) {
  mkdirSync(join(repo, PRIVATE), { recursive: true });
  writeFileSync(join(repo, PRIVATE, 'notes.md'), 'private\n');
  return { ...pinnedKitEnvironment(), NODE_OPTIONS: `--import=${HOOK}`, CREATOR_UNREADABLE: PRIVATE, CREATOR_UNREADABLE_CODE: code };
}

const SITUATIONS = [
  ['(a) a submodule at .claude/skills/autopilot, and nothing under .claude/ is ignored', IGNORES_NOTHING_THERE, (repo) => submoduleAt(repo, '.claude/skills/autopilot'), [STATE_LINE]],
  ['(b) a submodule at .claude/skills/autopilot, and .claude/* is ignored', IGNORES_CLAUDE, (repo) => submoduleAt(repo, '.claude/skills/autopilot'), ALL_BUT_SKILLS],
  ['(b) a submodule deeper on the way to a file of the kit', IGNORES_CLAUDE, (repo) => submoduleAt(repo, '.claude/skills/autopilot/references'), ALL_BUT_SKILLS],
  ['(c) a folder in .claude/skills/ that cannot be read, with EPERM', IGNORES_CLAUDE, (repo) => unreadable(repo, 'EPERM'), ALL_BUT_SKILLS],
  ['(c) a folder in .claude/skills/ that cannot be read, with EACCES', IGNORES_CLAUDE, (repo) => unreadable(repo, 'EACCES'), ALL_BUT_SKILLS],
  ['(c) a folder in .claude/skills/ that cannot be read, and nothing under .claude/ is ignored', IGNORES_NOTHING_THERE, (repo) => unreadable(repo, 'EPERM'), [STATE_LINE]],
];

for (const [label, given, prepare, added] of SITUATIONS) {
  test(`TC-rules-folder-visible-04 the team is built, and the place git or the disk cannot answer for gets no line: ${label}`, () => {
    const { repo } = projectWith(given);
    const env = prepare(repo);

    const result = runBuild(specOf('go-cli'), repo, env);

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).gitignoreAdded, added);
    assert.equal(textIn(repo), `${given}${added.map((line) => `${line}\n`).join('')}`);
    for (const path of ['.claude/agents/core.md', '.claude/settings.json', '.claude/autopilot-team.lock.json', 'CLAUDE.md']) assert.ok(existsSync(join(repo, path)), path);
  });
}

test('a fault in reading the folder that is not a missing right stops the build before it writes', () => {
  const { repo } = projectWith(IGNORES_CLAUDE);

  const result = runBuild(specOf('go-cli'), repo, unreadable(repo, 'EIO'));

  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /EIO: the test failed this read/);
  assert.equal(textIn(repo), IGNORES_CLAUDE);
  assert.equal(existsSync(join(repo, 'CLAUDE.md')), false);
});
