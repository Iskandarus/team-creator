// Every file of a rendered team, as a map from its path in the project to its text.

import { CONFIG_FILE } from '../../.kit/kit/scripts/autopilot/config/load.mjs';
import { mcpOf } from '../../.kit/kit/scripts/autopilot/kit/seed/mcp.mjs';
import { shippedProfile } from '../../setup/kit-check/profile/shipped.mjs';
import { configOf } from './config.mjs';
import { contextOf } from './context.mjs';
import { configFileOf, kitConfigText } from './kit/config/file.mjs';
import { KIT_SEEDS, TEST_CASES, pinnedSeed, seededFiles } from './kit/seeds.mjs';
import { kitOf } from './kit/value.mjs';
import { regressionBullet } from '../spec/regression.mjs';
import { settingsOf } from './settings.mjs';
import { renderFile } from './template.mjs';

const DOCS = {
  'docs/workflow/team.md': 'workflow/team.md',
  'docs/workflow/autopilot.md': 'workflow/autopilot.md',
  'docs/workflow/autopilot/testers.md': 'workflow/autopilot/testers.md',
  'docs/workflow/autopilot/run-journal.md': 'workflow/autopilot/run-journal.md',
  'docs/workflow/autopilot/relay.md': 'workflow/autopilot/relay.md',
  'docs/workflow/autopilot/failure-block.md': 'workflow/autopilot/failure-block.md',
  'docs/ops/service.md': 'ops/service.md',
};

/** The UX profile of a project with a UI. */
export const UX_PROFILE = 'docs/ux/profile.md';

const uxFile = ({ scenarios, ...ux }) => renderFile('ux-profile.md', { ...ux, scenarios: scenarios.map((text, index) => ({ number: index + 1, text })) });

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

const AGENTS = '.claude/agents/';

/** Where the team's language rules and its rule on kit files go when the project keeps its own `CLAUDE.md`. */
export const LANGUAGE_ASIDE = '.claude/CLAUDE.md';

const sectionIn = (text, heading) => {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start === -1) return '';
  const next = text.indexOf('\n## ', start + 1);
  return text.slice(start + 1, next === -1 ? undefined : next + 1).trimEnd();
};

const STRINGS_RULE = /no interface string/i;

function languageAside(spec, claude, kit) {
  const strings = spec.rules.filter((rule) => [rule.title, ...rule.bullets].some((text) => STRINGS_RULE.test(text))).map(({ title, bullets }) => [`## ${title}`, '', ...bullets.map((bullet) => `- ${bullet}`)].join('\n'));
  const bullet = regressionBullet(spec.regression);
  const regression = bullet === null ? [] : [`## Regression\n\n- ${bullet}`];
  const kitFiles = kit.has.update ? [sectionIn(claude, 'Kit files')] : [];
  const [title, rules] = bullet === null ? ['The language rules of the team', 'language rules'] : ['The language and regression rules of the team', 'language rules and its regression rule'];
  const intro = `The project keeps its own \`CLAUDE.md\`, and it stays as it is; Claude Code reads this file beside it, so the team's ${rules} hold here.`;
  return `${[`# ${title}`, intro, sectionIn(claude, 'Language'), ...strings, ...kitFiles, ...regression].join('\n\n')}\n`;
}

/** Whether `path` is where a team keeps one of its files, whatever its spec: an agent, the settings, the rules, a workflow doc, a template or the configuration. */
export const isTeamPath = (path) => (path.startsWith(AGENTS) && path.endsWith('.md')) || ['.claude/settings.json', '.mcp.json', 'CLAUDE.md', LANGUAGE_ASIDE, CONFIG_FILE, TEST_CASES, UX_PROFILE, ...Object.keys(DOCS), ...KIT_SEEDS].includes(path);

/** The team's files, the seeds and the starting text of the kit's own configuration read by `seed`; with `aside` the language rules and the rule on kit files go to `.claude/CLAUDE.md` too, for a project that keeps its own `CLAUDE.md`; `profile`, as `validProfile` gives it, is the kit every file is written for. */
export function teamFiles(spec, { aside = false, seed = pinnedSeed, profile = shippedProfile() } = {}) {
  const kit = kitOf(profile);
  const { raw, config } = configOf(spec, kit);
  const context = contextOf(spec, config, kit);
  const files = new Map();
  for (const role of context.roles) files.set(`.claude/agents/${role.name}.md`, renderFile('agents/author.md', { ...context, member: role }));
  for (const name of ['test-designer', 'reviewer', 'fixer']) files.set(`.claude/agents/${name}.md`, renderFile(`agents/${name}.md`, context));
  for (const tester of context.testers) files.set(`.claude/agents/${tester.name}.md`, renderFile('agents/tester.md', { ...context, member: tester }));
  files.set('.claude/settings.json', json(settingsOf(config, kit)));
  if (kit.roadmapServer) files.set('.mcp.json', json(mcpOf(config)));
  files.set('CLAUDE.md', renderFile('claude.md', context));
  if (aside) files.set(LANGUAGE_ASIDE, languageAside(spec, files.get('CLAUDE.md'), kit));
  for (const [path, template] of Object.entries(DOCS).filter(([path]) => !kit.unwritten.includes(path))) files.set(path, renderFile(template, context));
  if (spec.ux) files.set(UX_PROFILE, uxFile(spec.ux));
  for (const [path, text] of seededFiles(context, seed)) files.set(path, text);
  if (kit.own.config) files.set(CONFIG_FILE, json(raw));
  const kitConfig = configFileOf(profile);
  if (kitConfig !== null) files.set(kitConfig.path, kitConfigText(kitConfig, spec, config, seed));
  return files;
}
