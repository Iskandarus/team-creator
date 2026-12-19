import { CLONE, removeTempFolders } from '../../support.mjs';
import { branchFiles, exampleProfile, exampleSpec } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { buildOn, goProject, proposeOn } from '../described-kit/support.mjs';
import { teamHashes } from '../kit-profile/default-team.mjs';
import { committedHashes, descriptionHashes, recorded, withMessages } from '../kit-profile/proposal/record.mjs';
import { exampleKit } from './fixtures.mjs';

after(removeTempFolders);

const IN_REPOSITORY = " in the kit's repository";
const INSTALLER = '- The kit is installed by its own installer';
const TEAM = 'docs/workflow/team.md';
const CLAUDE = 'CLAUDE.md';
const AGENTS = '.claude/agents/';

const built = new Map();

function teamOn(name) {
  if (!built.has(name)) {
    const kit = exampleKit(name);
    const raw = exampleProfile(name, kit);
    const { repo } = goProject();
    const build = buildOn(repo, exampleSpec(raw));
    const proposed = proposeOn(repo);
    built.set(name, { kit, raw, build, proposed, files: build.status === 0 ? branchFiles(repo) : new Map() });
  }
  return built.get(name);
}

const occurrences = (text, path) => [...text.matchAll(new RegExp(`\`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\`(.{0,${IN_REPOSITORY.length}})`, 'g'))].map((match) => match[1]);
const pathsOf = ({ capabilities }) => Object.values(capabilities).filter((capability) => capability !== 'lacks').flatMap(({ files = [] }) => files.map((file) => file.split(': ')[0]));
const lines = (text) => text.split('\n');

test('TC-command-kit-paths-01 a team on the spec-kit profile names its task list as a file of the kit\'s repository and says once whose it is', () => {
  const { kit, build, files } = teamOn('spec-kit');

  assert.equal(build.status, 0, build.stderr);
  const claude = lines(files.get(CLAUDE));
  assert.ok(claude.includes(`- The task list (\`/speckit-tasks\` and \`templates/tasks-template.md\`${IN_REPOSITORY}) - the open and the finished work.`));
  const installer = `${INSTALLER}, which puts its files where it chooses: a path named as in the kit's repository is one of \`${kit.url}\` at \`v1.5.1\`, and this project need not hold it there.`;
  assert.deepEqual(claude.filter((line) => line === installer), [installer]);
  assert.ok(files.get(TEAM).includes(`1. The Lead takes the next task from the task list (\`/speckit-tasks\` and \`templates/tasks-template.md\`${IN_REPOSITORY}) and opens its branch.`));
});

test('TC-command-kit-paths-02 a team on the BMAD profile names every file of its kit as one of the kit\'s repository, in the documents and the pull request', () => {
  const { build, proposed, files } = teamOn('bmad-method');

  assert.equal(build.status, 0, build.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const claude = files.get(CLAUDE);
  assert.ok(claude.includes(`- **The kit has settings of its own** (\`/bmad setup\` and \`skills/core-tools/bmad/assets/config.template.toml\`${IN_REPOSITORY}):`));
  assert.ok(claude.includes(`The state of every ticket is kept by the kit (\`uv run _bmad/method/scripts/tickets.py mark <ref> <status>\` and \`docs/reference/ticket-tree.md\`${IN_REPOSITORY}).`));
  assert.ok(files.get(TEAM).includes(`kept by the kit (\`uv run _bmad/method/scripts/tickets.py mark <ref> <status>\` and \`docs/reference/ticket-tree.md\`${IN_REPOSITORY}): \`planned, backlog, in-progress, review, done, dropped\`.`));
  assert.ok(files.get('docs/workflow/autopilot.md').includes(`- One session after another, without the owner: \`/bmad-build-auto\` and \`docs/reference/autonomous-loop-contract.md\`${IN_REPOSITORY}.`));
  const body = lines(proposed.pulls[0].body);
  const section = body.slice(body.indexOf('### The kit'));
  assert.ok(section.includes(`- The kit's own configuration (\`skills/core-tools/bmad/assets/config.template.toml\`${IN_REPOSITORY}) is not written: whoever installs the kit sets it.`));
});

test('TC-command-kit-paths-03 every code-marked path of a command kit is followed at once by the kit\'s repository, and no agent file says it', () => {
  const expected = {
    'spec-kit': ['templates/tasks-template.md'],
    'bmad-method': ['skills/core-tools/bmad/assets/config.template.toml', 'docs/reference/ticket-tree.md', 'docs/reference/autonomous-loop-contract.md'],
  };
  for (const [name, paths] of Object.entries(expected)) {
    const { raw, proposed, files } = teamOn(name);
    const texts = [...files].filter(([path]) => !path.startsWith(AGENTS)).map(([, text]) => text).concat(proposed.pulls[0].body);
    for (const path of [...new Set([...pathsOf(raw), ...paths])]) {
      const found = texts.flatMap((text) => occurrences(text, path));
      assert.deepEqual(found.filter((after) => after !== IN_REPOSITORY), [], `${name} ${path}`);
      if (paths.includes(path)) assert.notDeepEqual(found, [], `${name} ${path} occurs`);
    }
    for (const [path, text] of files) {
      if (path.startsWith(AGENTS)) assert.ok(!text.includes(IN_REPOSITORY) && !text.includes(raw.source), path);
    }
  }
});

test('TC-command-kit-paths-04 a team on a copy kit and the default team never say a path is the kit\'s repository', () => {
  const { build, files } = teamOn('ccpm');

  assert.equal(build.status, 0, build.stderr);
  const all = [...files.values()].join('\n');
  for (const path of ['.claude/skills/ccpm/references/sync.md', '.claude/skills/ccpm/references/conventions.md']) {
    const found = occurrences(all, path);
    assert.notDeepEqual(found, [], path);
    assert.deepEqual(found.filter((next) => next.startsWith(' in ')), [], path);
  }
  assert.ok(!all.includes(IN_REPOSITORY) && !all.includes(INSTALLER));
  const recordedTeam = JSON.parse(readFileSync(join(CLONE, 'test', 'build', 'kit-profile', 'default-team.json'), 'utf8'));
  assert.deepEqual(teamHashes(), recordedTeam);
  assert.deepEqual(withMessages(descriptionHashes(), committedHashes()), recorded());
});
