// Every file of a rendered team, as a map from its path in the project to its text.

import { readFileSync } from 'node:fs';
import { mcpOf } from '../../../kit/scripts/autopilot/kit/seed/mcp.mjs';
import { configOf } from './config.mjs';
import { contextOf } from './context.mjs';
import { settingsOf } from './settings.mjs';
import { TemplateError, renderFile } from './template.mjs';

const KIT = new URL('../../../kit/', import.meta.url);
const KIT_SEEDS = ['.github/pull_request_template.md', '.github/ISSUE_TEMPLATE/task.md', '.github/ISSUE_TEMPLATE/bug.md', '.github/ISSUE_TEMPLATE/config.yml'];
const SEED_LEVELS = /^ {2}- A project that tests on devices adds its device levels to its own copy of this file\..*$/m;
const SEED_OWNER = /^This file is a seed of the autopilot kit: .*$/m;

const DOCS = {
  'docs/workflow/team.md': 'workflow/team.md',
  'docs/workflow/autopilot.md': 'workflow/autopilot.md',
  'docs/workflow/autopilot/testers.md': 'workflow/autopilot/testers.md',
  'docs/workflow/autopilot/run-journal.md': 'workflow/autopilot/run-journal.md',
  'docs/workflow/autopilot/relay.md': 'workflow/autopilot/relay.md',
  'docs/workflow/autopilot/failure-block.md': 'workflow/autopilot/failure-block.md',
  'docs/ops/service.md': 'ops/service.md',
};

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const kitSeed = (path) => readFileSync(new URL(path, KIT), 'utf8').replace(/\r\n/g, '\n');

function testCases(context) {
  const seed = kitSeed('docs/workflow/test-cases.md');
  if (!SEED_LEVELS.test(seed) || !SEED_OWNER.test(seed)) throw new TemplateError('kit docs/workflow/test-cases.md: the line of the device levels or of the seed has moved');
  const levels = context.testers.map((tester) => `  - \`${tester.level}\`: checked by \`${tester.name}\`, ${tester.duties}. It needs no test; \`ready\` does not ask for one, and the tester's report is its evidence.`);
  const noLevels = '  - This project has no device level: every case is `unit` or `integration`.';
  return seed
    .replace(SEED_OWNER, 'The project owns this file and edits it freely, for example to add a device level when a tester joins the team.')
    .replace(SEED_LEVELS, levels.length > 0 ? levels.join('\n') : noLevels);
}

const AGENTS = '.claude/agents/';

/** Whether `path` is where a team keeps one of its files, whatever its spec: an agent, the settings, the rules, a workflow doc, a template or the configuration. */
export const isTeamPath = (path) => (path.startsWith(AGENTS) && path.endsWith('.md')) || ['.claude/settings.json', '.mcp.json', 'CLAUDE.md', 'autopilot.config.json', 'docs/workflow/test-cases.md', ...Object.keys(DOCS), ...KIT_SEEDS].includes(path);

export function teamFiles(spec) {
  const { raw, config } = configOf(spec);
  const context = contextOf(spec, config);
  const files = new Map();
  for (const role of context.roles) files.set(`.claude/agents/${role.name}.md`, renderFile('agents/author.md', { ...context, member: role }));
  for (const name of ['test-designer', 'reviewer', 'fixer']) files.set(`.claude/agents/${name}.md`, renderFile(`agents/${name}.md`, context));
  for (const tester of context.testers) files.set(`.claude/agents/${tester.name}.md`, renderFile('agents/tester.md', { ...context, member: tester }));
  files.set('.claude/settings.json', json(settingsOf(config)));
  files.set('.mcp.json', json(mcpOf(config)));
  files.set('CLAUDE.md', renderFile('claude.md', context));
  for (const [path, template] of Object.entries(DOCS)) files.set(path, renderFile(template, context));
  files.set('docs/workflow/test-cases.md', testCases(context));
  for (const path of KIT_SEEDS) files.set(path, kitSeed(path));
  files.set('autopilot.config.json', json(raw));
  return files;
}
