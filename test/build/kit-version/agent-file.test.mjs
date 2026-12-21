import { OWNERS_KIT, PINNED_TAG, buildAt, describedTree, pinnedTree, versionDescription, versionedKit } from './support.mjs';
import { KIT_AGENT, agentText, agentsTree } from './kit-agents.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { git, projectWithOrigin, removeTempFolders, specOf } from '../../support.mjs';
import { hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';

after(removeTempFolders);

const QA_AGENT = '.claude/agents/qa-kit.md';
const LOCK = 'autopilot-kit.lock.json';

const ROLE = { folders: ['tools/'], title: 'tools engineer', description: 'Works in tools/', duties: 'the tools', reason: 'the tools change apart from the command' };
const TESTER = { group: 'desktop', level: 'device-linux', title: 'desktop tester', description: 'Tests the command on Linux', duties: 'every option of the command', reason: 'the owner runs the command on Linux' };

const made = new Map();

/** The stand-in whose v16 ships the agent file `path`, made once. */
function kitShipping(path) {
  if (!made.has(path)) made.set(path, versionedKit({ [PINNED_TAG]: pinnedTree, v15: describedTree(versionDescription()), v16: agentsTree([path]) }));
  return made.get(path);
}

const lineOf = (field, path, whom) => `team spec: ${field} has the agent file ${path}, which the kit at v16 of ${OWNERS_KIT} ships as its own; give the ${whom} another name, and nothing was written.\n`;

/** Commits the lock of the stand-in's v16 and its agent file into `repo`, as an install of that version leaves them. */
function trackInstalled(repo, kit) {
  const text = agentText(KIT_AGENT);
  mkdirSync(dirname(join(repo, KIT_AGENT)), { recursive: true });
  writeFileSync(join(repo, KIT_AGENT), text);
  const lock = { source: OWNERS_KIT, tag: 'v16', commit: kit.commits.v16, files: { [KIT_AGENT]: createHash('sha256').update(text).digest('hex') } };
  writeFileSync(join(repo, LOCK), `${JSON.stringify(lock, null, 2)}\n`);
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'Install the kit at v16'], repo);
}

const EXAMPLES = {
  '(a) the role autopilot-read-only': { path: KIT_AGENT, spec: () => ({ ...specOf('go-cli'), roles: { ...specOf('go-cli').roles, 'autopilot-read-only': ROLE } }), line: lineOf('roles.autopilot-read-only', KIT_AGENT, 'role') },
  '(b) the tester qa-kit': { path: QA_AGENT, spec: () => ({ ...specOf('go-cli'), testers: { 'qa-kit': TESTER } }), line: lineOf('testers.qa-kit', QA_AGENT, 'tester') },
  '(c) the role autopilot-read-only in a project that tracks v16 installed': { path: KIT_AGENT, spec: () => ({ ...specOf('go-cli'), roles: { ...specOf('go-cli').roles, 'autopilot-read-only': ROLE } }), line: lineOf('roles.autopilot-read-only', KIT_AGENT, 'role'), installed: true },
};

for (const [example, { path, spec, line, installed = false }] of Object.entries(EXAMPLES)) {
  test(`TC-kit-agent-file-03 a member whose agent file the version ships stops the build before any write: ${example}`, () => {
    const kit = kitShipping(path);
    const { repo } = projectWithOrigin({ gitignore: '.claude/*\n' });
    if (installed) trackInstalled(repo, kit);
    const head = git(['rev-parse', 'HEAD'], repo);

    const built = buildAt(repo, spec(), kit.url);

    assert.equal(built.status, 1, built.stdout + built.stderr);
    assert.equal(built.stdout, '');
    assert.equal(built.stderr, line);
    assert.equal(statusOf(repo), '');
    assert.equal(git(['rev-parse', 'HEAD'], repo), head);
    assert.equal(hasCreatorFolder(repo), false);
  });
}
