import { VARIANTS, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validProfile } from '../../../../setup/kit-check/profile/format.mjs';
import { documentsOf } from '../support.mjs';
import { commandProfile } from '../../../setup/command-kit/support.mjs';

const IN_REPOSITORY = " in the kit's repository";
const KIT = { url: 'https://example.com/kit.git' };
const INSTALLER = '- The kit is installed by its own installer';

const textOf = (team) => [...documentsOf(team).values()].join('\n');
const profileOn = (changes) => validProfile(commandProfile(KIT, changes));

test('TC-command-kit-paths-05 a command kit names its task file as a file of the kit\'s repository, and one with no file names none', () => {
  const withFile = teamOn(VARIANTS.bot, profileOn());

  const claude = withFile.get('CLAUDE.md').split('\n');
  assert.ok(claude.includes(`- The task list (\`tasks.md\`${IN_REPOSITORY}) - the open and the finished work.`));
  const lines = claude.filter((line) => line.startsWith(INSTALLER));
  assert.deepEqual(lines.length, 1);
  assert.ok(lines[0].includes(`one of \`${KIT.url}\` at \`v3\``), lines[0]);

  const commands = { commands: [{ run: './bin/kit.sh next', held: 'bin/kit.sh' }] };
  const withoutFile = teamOn(VARIANTS.bot, profileOn({ capabilities: { ...commandProfile(KIT).capabilities, tasks: commands } }));

  const text = textOf(withoutFile);
  assert.ok(!text.includes(IN_REPOSITORY));
  assert.ok(!text.includes(INSTALLER));
});

test('TC-command-kit-paths-06 a command kit names its roadmap file as a file of the kit\'s repository, in the Lead\'s last commit too', () => {
  const roadmap = 'plan/roadmap.md';
  const capabilities = { ...commandProfile(KIT).capabilities, roadmap: { files: [roadmap] } };
  const team = teamOn(VARIANTS.bot, profileOn({ capabilities }));

  const marked = `\`${roadmap}\`${IN_REPOSITORY}`;
  const commit = `takes the row of the task out of ${marked}`;
  assert.ok(team.get('CLAUDE.md').includes(commit));
  assert.ok(team.get('docs/workflow/team.md').includes(commit));
  for (const [path, text] of documentsOf(team)) {
    if (path === '.claude/autopilot-team.lock.json') continue;
    assert.deepEqual([...text.matchAll(new RegExp(`\`${roadmap}\`(.{0,${IN_REPOSITORY.length}})`, 'g'))].filter(([, after]) => after !== IN_REPOSITORY), [], path);
    if (path.startsWith('.claude/agents/')) assert.ok(!text.includes(IN_REPOSITORY), path);
  }
});
