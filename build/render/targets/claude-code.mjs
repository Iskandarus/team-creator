// The target Claude Code: the agents, the settings and the rules of a team as Claude Code reads them, with the commits and the words of a proposal for them.

import { skillName } from '../../../setup/kit-check/profile/ux/rules.mjs';
import { regressionBullet } from '../../spec/regression.mjs';
import { settingsOf } from '../settings.mjs';
import { renderFile } from '../template.mjs';
import { rightsIn } from './claude-code-rights.mjs';

const AGENTS = '.claude/agents/';
const SETTINGS = '.claude/settings.json';
const RULES = 'CLAUDE.md';

/** Where the team's language rules and its rule on kit files go when the project keeps its own `CLAUDE.md`. */
export const LANGUAGE_ASIDE = '.claude/CLAUDE.md';

const MODELS = { light: 'haiku', main: 'sonnet', strong: 'opus' };

/** The model of Claude Code a role or a tester starts on: its own `model`, else the one of its tier. */
const modelFor = ({ model, tier }) => model ?? MODELS[tier];

const EVERY_TEAM = ['test-designer', 'reviewer', 'fixer'];
const STRINGS_RULE = /no interface string/i;

const agentPath = (name) => `${AGENTS}${name}.md`;

/** What the agent `name` is told of a UI task, null for one that takes no part; `loads` is the skill Claude Code gives it at its start, null when the file of the rules lies where Claude Code loads no skill from. */
function uiTaskOf({ uiTasks }, name) {
  const task = uiTasks?.agents.get(name);
  if (task === undefined) return null;
  const loads = task.skill === null ? undefined : skillName(task.skill);
  return { ...task, loads: loads !== undefined && task.skill === `.claude/skills/${loads}/SKILL.md` ? loads : null };
}

const sectionIn = (text, heading) => {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start === -1) return '';
  const next = text.indexOf('\n## ', start + 1);
  return text.slice(start + 1, next === -1 ? undefined : next + 1).trimEnd();
};

function languageAside({ rules, regression, kit }, claude) {
  const strings = rules.filter((rule) => [rule.title, ...rule.bullets].some((text) => STRINGS_RULE.test(text))).map(({ title, bullets }) => [`## ${title}`, '', ...bullets.map((bullet) => `- ${bullet}`)].join('\n'));
  const regressionRule = regression === null ? [] : [`## Regression\n\n- ${regression}`];
  const kitFiles = kit.has.update ? [sectionIn(claude, 'Kit files')] : [];
  const [title, held] = regression === null ? ['The language rules of the team', 'language rules'] : ['The language and regression rules of the team', 'language rules and its regression rule'];
  const intro = `The project keeps its own \`CLAUDE.md\`, and it stays as it is; Claude Code reads this file beside it, so the team's ${held} hold here.`;
  return `${[`# ${title}`, intro, sectionIn(claude, 'Language'), ...strings, ...kitFiles, ...regressionRule].join('\n\n')}\n`;
}

const agentFile = (template, model, name, own = {}) => [agentPath(name), renderFile(`agents/${template}.md`, { ...model, ...own, uiTask: uiTaskOf(model, name) })];

const memberFile = (template, model, member) => agentFile(template, model, member.name, { member: { ...member, model: modelFor(member) } });

const agentsOf = (model) => new Map([
  ...model.roles.map((role) => memberFile('author', model, role)),
  ...EVERY_TEAM.map((name) => agentFile(name, model, name)),
  ...model.testers.map((tester) => memberFile('tester', model, tester)),
  [SETTINGS, `${JSON.stringify(settingsOf(model.config, model.kit), null, 2)}\n`],
]);

function rulesOf(model) {
  const claude = renderFile('claude.md', model);
  return new Map([[RULES, claude], ...(model.aside ? [[LANGUAGE_ASIDE, languageAside(model, claude)]] : [])]);
}

function asideSentence(spec, kit) {
  const regression = regressionBullet(spec?.regression) === null ? '' : ', and the Regression section with the rule the owner chose';
  const kitFiles = kit.has.update ? `${regression === '' ? ', and' : ','} the Kit files section with the rule on a change the project needs in a kit file` : '';
  return `The project keeps its own \`CLAUDE.md\`, and it stays byte for byte. The team's language rules went to \`.claude/CLAUDE.md\`, which Claude Code reads beside it: the Language section of the team's rules and the rule on where user-visible text lives${kitFiles}${regression}. The other sections the creator writes into a team's \`CLAUDE.md\` are not applied.`;
}

export const claudeCode = {
  name: 'claude-code',
  modelFor,
  files: (model) => ({ agents: agentsOf(model), rules: rulesOf(model) }),
  owns: (path) => (path.startsWith(AGENTS) && path.endsWith('.md')) || [SETTINGS, RULES, LANGUAGE_ASIDE].includes(path),
  newCommits: [
    { paths: ['.claude/'], message: "Add the team's agents and its Claude Code settings\n\nEach role of the team spec gets its agent, beside the test designer,\nthe reviewer and the fixer every team has, and the creator's record\nholds the hash of every file it wrote." },
    { paths: [RULES], message: 'Add the rules of the work in CLAUDE.md\n\nThe rules and traps every chat and agent of the project reads first.' },
  ],
  editCommits: [
    { paths: ['.claude/'], message: "Update the team's agents, its settings and the creator's record\n\nThe agents of the new spec, and the record of what the creator wrote,\nso the next edit tells the creator's files from the project's." },
    { paths: [RULES], message: 'Update the rules of the work in CLAUDE.md\n\nThe rules of the new spec, written only where the project left the\nfile as the creator wrote it.' },
  ],
  phrases: ['the agents of `.claude/agents/` with the settings', 'the rules of the work in `CLAUDE.md`'],
  rights: rightsIn(SETTINGS),
  sections: ({ spec, build, kit }) => ((build?.written ?? []).includes(LANGUAGE_ASIDE) ? [{ title: "The team's language rules beside the project's CLAUDE.md", lines: [asideSentence(spec, kit)] }] : []),
};
