import { git, removeTempFolders } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { startingCopy } from '../../live/runs/copy.mjs';
import { RUNS } from '../../live/runs/table.mjs';
import { fakeHome, liveRoot, sourceRepo } from './support.mjs';

after(removeTempFolders);

const PDM_GITIGNORE = 'node_modules/\r\n.claude/*\r\n!.claude/skills/\r\n';
const PDM = {
  'CLAUDE.md': '# Photo Duplicates Manager\r\n\r\nThe rules of the work.\r\n',
  '.claude/skills/deploy-wiring/SKILL.md': '---\nname: deploy-wiring\n---\nWire a deploy.\n',
  '.github/workflows/tests.yml': 'name: tests\n',
  '.github/workflows/claude.yml': 'name: claude\r\n',
  '.github/workflows/claude-code-review.yml': 'name: claude review\n',
  'asp-back/PhotoDuplicatesManager.sln': 'Microsoft Visual Studio Solution File\r\n',
  'front-end/package.json': '{ "name": "front-end" }\n',
  '.gitignore': PDM_GITIGNORE,
};
const PDM_UNTRACKED = { '.claude/settings.local.json': '{}\n' };

const SOURCES = {
  'agent-office-empty': [{ 'README.md': '# Agent office\n' }, {}],
  'secretgram-description': [{ '.claude/CLAUDE.md': '# Secretgram rules\n', 'docs/SPEC.md': '# Spec\n', 'docs/ORDER.md': '# Order\n', 'docs/design/security.md': '# Security\n', '.gitignore': 'secrets.json\n' }, { 'notes.md': 'the owner notes\n' }],
  'pdm-no-team': [PDM, PDM_UNTRACKED],
  'pdm-own-claude': [PDM, PDM_UNTRACKED],
  'tgrm-rebuild-client': [
    Object.fromEntries(['README.md', 'app/lib/main.dart', 'docs/ops/release.md', 'scripts/qa/type-secret.mjs', 'CLAUDE.md', 'AGENTS.md', '.claude/agents/flutter.md', '.claude/settings.json', '.mcp.json', 'docs/workflow/team.md', 'docs/ops/service.md', '.github/pull_request_template.md', '.github/ISSUE_TEMPLATE/task.md', 'autopilot.config.json', 'scripts/autopilot/relay.mjs', 'plugins/example-team/p.json'].map((path) => [path, `${path}\n`])),
    {},
  ],
};

const PRESENT = {
  'agent-office-empty': ['README.md'],
  'secretgram-description': ['.gitignore', 'docs/ORDER.md', 'docs/SPEC.md', 'docs/design/security.md'],
  'pdm-no-team': ['.github/workflows/claude-code-review.yml', '.github/workflows/claude.yml', '.github/workflows/tests.yml', '.gitignore', 'asp-back/PhotoDuplicatesManager.sln', 'front-end/package.json'],
  'pdm-own-claude': ['.claude/skills/deploy-wiring/SKILL.md', '.github/workflows/claude-code-review.yml', '.github/workflows/claude.yml', '.github/workflows/tests.yml', '.gitignore', 'CLAUDE.md', 'asp-back/PhotoDuplicatesManager.sln', 'front-end/package.json'],
  'tgrm-rebuild-client': ['README.md', 'app/lib/main.dart', 'docs/ops/release.md', 'scripts/qa/type-secret.mjs'],
};

const ABSENT = {
  'secretgram-description': ['.claude/CLAUDE.md', 'notes.md'],
  'pdm-no-team': ['CLAUDE.md', '.claude/skills/deploy-wiring/SKILL.md', '.claude/settings.local.json'],
  'pdm-own-claude': ['.claude/settings.local.json', 'autopilot.config.json', '.claude/autopilot-team.lock.json'],
};

const BYTES = { 'pdm-own-claude': ['CLAUDE.md', '.claude/skills/deploy-wiring/SKILL.md', '.github/workflows/claude.yml'] };

test('TC-creator-scored-runs-03 each run starts from a copy of one commit on main with no remote and no autopilot state, in its own starting state', () => {
  const home = fakeHome();
  const root = liveRoot();
  for (const [name, [files, untracked]] of Object.entries(SOURCES)) {
    const source = sourceRepo(RUNS[name].repository.split('/')[1], files, untracked);
    const run = { ...RUNS[name], commit: git(['rev-parse', 'HEAD'], source) };

    const { repo } = startingCopy(run, { source, root, home });

    assert.equal(repo, join(root, name, 'copy', RUNS[name].repository.split('/')[1]));
    assert.equal(git(['rev-list', '--count', '--all'], repo), '1', name);
    assert.equal(git(['branch', '--list', '--format=%(refname:short)'], repo), 'main', name);
    assert.equal(git(['remote'], repo), '', name);
    assert.equal(existsSync(join(repo, '.git', 'autopilot')), false, name);
    assert.equal(git(['status', '--porcelain', '--untracked-files=all', '--ignored'], repo), '', name);
    assert.deepEqual(git(['ls-files'], repo).split('\n').sort(), PRESENT[name], name);
    for (const path of ABSENT[name] ?? []) assert.equal(existsSync(join(repo, path)), false, `${name} holds ${path}`);
    for (const path of BYTES[name] ?? []) assert.deepEqual(readFileSync(join(repo, path)), readFileSync(join(source, path)), `${name}: ${path} is not byte-identical`);
  }
});
