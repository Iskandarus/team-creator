// The web front end with a UI, its folders and a browser tester on two made-up kits, `lantern` with UX rules and `ember` with none, and what a team says of a UI task.

import { git, projectWithOrigin, sectionOf } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { teamFiles } from '../../../../build/render/files.mjs';
import { validSpec } from '../../../../build/spec/validate.mjs';
import { treeKit } from '../../../setup/copied-into/support.mjs';
import { KEYS } from '../../../setup/kit-profile/support.mjs';
import { MERGES, buildOn, proposeOn } from '../../described-kit/support.mjs';
import { UX, uiSpec } from '../support.mjs';

export const PROFILE_LINE = 'Before a UI task read `docs/ux/profile.md`: who the users are, their 3 main scenarios and the platforms.';
export const REPORT = 'The UX report has one line per rule: `pass`, `fail` or `not checked` with the reason.';
export const NONE = '- The kit declares no UX rules of its own: the UX report goes by the 3 main scenarios of `docs/ux/profile.md` on each platform.';
export const partLine = (skill, part) => (part === undefined ? `The UX rules are in \`${skill}\`: keep to them in a UI task.` : `Your part of the UX rules of \`${skill}\` is \`${part}\`: read it before a UI task and keep to it.`);

export const BRANCH = 'creator/build-team';
export const TEAM = 'docs/workflow/team.md';
export const AUTOPILOT = 'docs/workflow/autopilot.md';
export const TESTERS = 'docs/workflow/autopilot/testers.md';
export const SKILL = '.claude/skills/screen-care/SKILL.md';
export const PARTS = '.claude/skills/screen-care/parts/';
export const PART_OF = { 'test-designer': 'cases', web: 'code', reviewer: 'review', 'qa-browser': 'test' };
export const UI_AGENTS = Object.keys(PART_OF);

export const agentPath = (name) => `.claude/agents/${name}.md`;

const RULE_FILES = Object.fromEntries(Object.values(PART_OF).map((part) => [part, `skills/screen-care/parts/${part}.md`]));

/** The `uxRules` of `lantern`, fresh. */
export const uxRules = () => ({ skill: 'skills/screen-care/SKILL.md', parts: { ...RULE_FILES } });

const LANTERN = {
  'skills/lantern/run.sh': '#!/bin/sh\n# lights the lantern\n',
  'skills/lantern/look.sh': '#!/bin/sh\n# shows a build to a tester\n',
  'skills/lantern/tasks.md': '- [ ] one\n',
  'skills/screen-care/SKILL.md': '---\nname: screen-care\n---\n\nHow a screen treats the one who uses it.\n',
  ...Object.fromEntries(Object.entries(RULE_FILES).map(([part, path]) => [path, `# The rules for ${part}\n`])),
  'skills/screen-care/platforms/web.md': '# How a page is checked\n',
};

const EMBER = { 'embers/glow.sh': '#!/bin/sh\n# starts the fire\n', 'embers/watch.sh': '#!/bin/sh\n# shows a build to a tester\n', 'embers/list.md': '- [ ] one\n' };

const command = (run, held) => ({ commands: [{ run, held }] });

/** The profile of a made-up kit at its one commit, everything it does not name lacked. */
const profileOf = ({ url, commit }, install, { uxRules: rules, ...capabilities }) => ({
  source: url,
  pin: { commit },
  install,
  capabilities: { ...Object.fromEntries(KEYS.map((key) => [key, 'lacks'])), ...capabilities, ...(rules === undefined ? {} : { uxRules: rules }) },
});

const kits = new Map();

/** The bare repository of the files `texts`, made once for each `name`. */
function kitNamed(name, texts) {
  if (!kits.has(name)) kits.set(name, treeKit(texts));
  return kits.get(name);
}

/** The profile of `lantern`, copied from skills/ into `to`, with `changes` over its capabilities; one given as undefined is not declared. */
export const lantern = (changes = {}, to = '.claude/skills/') => profileOf(kitNamed('lantern', LANTERN), { way: 'copy', files: ['skills/'], into: { from: 'skills/', to } }, {
  start: command(`bash ${to}lantern/run.sh`, 'skills/lantern/run.sh'),
  tasks: { files: ['skills/lantern/tasks.md'], words: { done: '[x]' } },
  testers: command(`bash ${to}lantern/look.sh`, 'skills/lantern/look.sh'),
  uxRules: uxRules(),
  ...changes,
});

/** The profile of `ember`, copied at its own paths, which declares no UX rules. */
export const ember = () => profileOf(kitNamed('ember', EMBER), { way: 'copy', files: ['embers/'] }, {
  start: command('bash embers/glow.sh', 'embers/glow.sh'),
  tasks: { files: ['embers/list.md'], words: { done: '[x]' } },
  testers: command('bash embers/watch.sh', 'embers/watch.sh'),
});

const TESTER = { group: 'browser', level: 'device-web', title: 'browser tester', description: 'Checks the page in a browser', duties: 'what the members see on the page', reason: 'the tests do not open the page' };

const asked = (spec) => ({ ...spec, owner: { ...spec.owner, channel: 'chat', merges: MERGES } });

/** `spec` with the questions in the chat on the kit of `profile`, which has no use for the service and the worktrees; on the default kit without one. */
export function onKit(spec, profile) {
  if (profile === undefined) return asked(spec);
  const { service, worktrees, ...rest } = asked(spec);
  return { ...rest, kit: { source: profile.source, commit: profile.pin.commit, profile } };
}

/** The spec UI on the kit of `profile`, with `folders` in its `ux`, none for null, and `changes` over its fields. */
export const UI = (profile, { folders = ['web/'], ...changes } = {}) => onKit({
  ...uiSpec(folders === null ? UX : { ...UX, folders }),
  deviceCheck: { kind: 'browser', url: 'http://localhost:4173' },
  testers: { 'qa-browser': TESTER },
  ...changes,
}, profile);

/** The files of the team of `spec`, rendered in process on the kit it describes. */
export function rendered(spec, options = {}) {
  const valid = validSpec(spec);
  return teamFiles(valid, { ...(valid.kit?.profile === undefined ? {} : { profile: valid.kit.profile }), ...options });
}

/** The project after a build of `spec` that passed, with the reader of a file it wrote. */
export function built(spec) {
  const { repo } = projectWithOrigin();
  const run = buildOn(repo, spec);
  assert.equal(run.status, 0, run.stderr);
  return repo;
}

/** The files of a build of `spec` on its branch, by their paths, and the description of its pull request. */
export function proposed(spec) {
  const repo = built(spec);
  const run = proposeOn(repo);
  assert.equal(run.status, 0, run.stderr);
  const paths = git(['diff', '--name-only', `main...${BRANCH}`], repo).split('\n');
  return { files: new Map(paths.map((path) => [path, git(['show', `${BRANCH}:${path}`], repo)])), body: run.pulls[0].body };
}

export const linesOf = (text) => text.split('\n');

export const countOf = (text, line) => linesOf(text).filter((one) => one === line).length;

/** The lines of the front matter of an agent. */
export const frontOf = (text) => linesOf(text).slice(1, linesOf(text).indexOf('---', 1));

/** The entries of `skills` in the front matter of an agent, undefined when it has no such field. */
export function skillsOf(text) {
  const front = frontOf(text);
  const at = front.indexOf('skills:');
  if (at === -1) return undefined;
  const rest = front.slice(at + 1);
  const end = rest.findIndex((line) => !line.startsWith('  '));
  return rest.slice(0, end === -1 ? undefined : end);
}

/** The names of the agents among `files` whose text `holds`. */
export const agentsWhere = (files, holds) => [...files].filter(([path, text]) => path.startsWith('.claude/agents/') && holds(text)).map(([path]) => path.slice('.claude/agents/'.length, -'.md'.length));

/** The lines of an agent on the UX rules of its kit, with the part or without one. */
export const ruleLines = (text) => linesOf(text).filter((line) => /^(?:Your part of the UX rules|The UX rules are in)/.test(line));

export const kitSectionOf = (body) => {
  const start = body.indexOf('### The kit\n');
  return start === -1 ? '' : body.slice(start, body.indexOf('\n##', start + 1));
};

export { sectionOf };
