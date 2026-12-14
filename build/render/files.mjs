// Every file of a rendered team, as a map from its path in the project to its text.

import { readFileSync } from 'node:fs';
import { mcpOf } from '../../.kit/kit/scripts/autopilot/kit/seed/mcp.mjs';
import { SEED_LEVELS, SEED_OWNER } from '../../setup/kit-check/contract.mjs';
import { shippedProfile } from '../../setup/kit-check/profile/shipped.mjs';
import { configOf } from './config.mjs';
import { contextOf } from './context.mjs';
import { kitOf } from './kit/value.mjs';
import { regressionBullet } from '../spec/regression.mjs';
import { settingsOf } from './settings.mjs';
import { TemplateError, renderFile } from './template.mjs';

const KIT = new URL('../../.kit/kit/', import.meta.url);
const KIT_SEEDS = ['.github/pull_request_template.md', '.github/ISSUE_TEMPLATE/task.md', '.github/ISSUE_TEMPLATE/bug.md', '.github/ISSUE_TEMPLATE/config.yml'];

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

/** The text of the seed at `path` of the creator's pinned kit, with LF line ends. */
export const pinnedSeed = (path) => readFileSync(new URL(path, KIT), 'utf8').replace(/\r\n/g, '\n');

function testCases(context, kitSeed) {
  const seed = kitSeed('docs/workflow/test-cases.md');
  if (!SEED_LEVELS.test(seed) || !SEED_OWNER.test(seed)) throw new TemplateError('kit docs/workflow/test-cases.md: the line of the device levels or of the seed has moved');
  const levels = context.testers.map((tester) => `  - \`${tester.level}\`: checked by \`${tester.name}\`, ${tester.duties}. It needs no test; \`ready\` does not ask for one, and the tester's report is its evidence.`);
  const noLevels = '  - This project has no device level: every case is `unit` or `integration`.';
  return seed
    .replace(SEED_OWNER, 'The project owns this file and edits it freely, for example to add a device level when a tester joins the team.')
    .replace(SEED_LEVELS, levels.length > 0 ? levels.join('\n') : noLevels);
}

const AGENTS = '.claude/agents/';

/** Where the team's language rules go when the project keeps its own `CLAUDE.md`. */
export const LANGUAGE_ASIDE = '.claude/CLAUDE.md';

const sectionIn = (text, heading) => {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start === -1) return '';
  const next = text.indexOf('\n## ', start + 1);
  return text.slice(start + 1, next === -1 ? undefined : next + 1).trimEnd();
};

const STRINGS_RULE = /no interface string/i;

function languageAside(spec, claude) {
  const strings = spec.rules.filter((rule) => [rule.title, ...rule.bullets].some((text) => STRINGS_RULE.test(text))).map(({ title, bullets }) => [`## ${title}`, '', ...bullets.map((bullet) => `- ${bullet}`)].join('\n'));
  const bullet = regressionBullet(spec.regression);
  const regression = bullet === null ? [] : [`## Regression\n\n- ${bullet}`];
  const [title, rules] = bullet === null ? ['The language rules of the team', 'language rules'] : ['The language and regression rules of the team', 'language rules and its regression rule'];
  const intro = `The project keeps its own \`CLAUDE.md\`, and it stays as it is; Claude Code reads this file beside it, so the team's ${rules} hold here.`;
  return `${[`# ${title}`, intro, sectionIn(claude, 'Language'), ...strings, ...regression].join('\n\n')}\n`;
}

/** Whether `path` is where a team keeps one of its files, whatever its spec: an agent, the settings, the rules, a workflow doc, a template or the configuration. */
export const isTeamPath = (path) => (path.startsWith(AGENTS) && path.endsWith('.md')) || ['.claude/settings.json', '.mcp.json', 'CLAUDE.md', LANGUAGE_ASIDE, 'autopilot.config.json', 'docs/workflow/test-cases.md', ...Object.keys(DOCS), ...KIT_SEEDS].includes(path);

/** The team's files, the seeds read by `seed`; with `aside` the language rules go to `.claude/CLAUDE.md` too, for a project that keeps its own `CLAUDE.md`; `profile`, as `validProfile` gives it, is the kit the documents speak of. */
export function teamFiles(spec, { aside = false, seed = pinnedSeed, profile = shippedProfile() } = {}) {
  const kit = kitOf(profile);
  const { raw, config } = configOf(spec);
  const context = contextOf(spec, config, kit);
  const files = new Map();
  for (const role of context.roles) files.set(`.claude/agents/${role.name}.md`, renderFile('agents/author.md', { ...context, member: role }));
  for (const name of ['test-designer', 'reviewer', 'fixer']) files.set(`.claude/agents/${name}.md`, renderFile(`agents/${name}.md`, context));
  for (const tester of context.testers) files.set(`.claude/agents/${tester.name}.md`, renderFile('agents/tester.md', { ...context, member: tester }));
  files.set('.claude/settings.json', json(settingsOf(config, kit)));
  files.set('.mcp.json', json(mcpOf(config)));
  files.set('CLAUDE.md', renderFile('claude.md', context));
  if (aside) files.set(LANGUAGE_ASIDE, languageAside(spec, files.get('CLAUDE.md')));
  for (const [path, template] of Object.entries(DOCS).filter(([path]) => !kit.unwritten.includes(path))) files.set(path, renderFile(template, context));
  files.set('docs/workflow/test-cases.md', testCases(context, seed));
  for (const path of KIT_SEEDS) files.set(path, seed(path));
  files.set('autopilot.config.json', json(raw));
  return files;
}
