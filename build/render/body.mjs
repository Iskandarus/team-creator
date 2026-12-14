// The description of the pull request that proposes a team, from its spec and what the build did.

import { STATE_LINE } from '../gitignore.mjs';
import { regressionBullet } from '../spec/regression.mjs';
import { addProjectLines } from './add-project.mjs';

const code = (text) => `\`${text}\``;
const phrase = (text) => text.trim().replace(/\.$/, '');

export function roleLines(spec) {
  const roles = Object.entries(spec.roles ?? {}).map(([name, role]) => `- ${code(name)} (${role.folders.map(code).join(', ')}): ${phrase(role.duties)}. Why: ${phrase(role.reason)}.`);
  const testers = Object.entries(spec.testers ?? {}).map(([name, tester]) => `- ${code(name)} (${code(tester.level)}): ${phrase(tester.duties)}. Why: ${phrase(tester.reason)}.`);
  return [...roles, '- `test-designer`, `reviewer` and `fixer`: every team has them, so the cases come before the work, a reader other than the author reviews it, and a round of mechanical findings costs little.', ...testers];
}

const PREVIEW = "Not to paste yet: after the merge the creator's setup takes or creates the board, and its registration step hands this block again with the board's number, the one to paste. This one shows what the registration will ask.";

const registration = (spec) => (spec.owner?.channel === 'bot' ? [PREVIEW, '', ...addProjectLines(spec)] : addProjectLines(spec));

/** The line of a proposal body that gives the result of the kit's form check on its branch. */
export const formLine = (form) => `- The kit's form check on this branch: ${phrase(form)}.`;

const SEE_TEAM = "The project's `.gitignore` ignores `.claude/*`; the lines for `.claude/` let git see the team's files there.";
const IGNORE_STATE = "`.autopilot/` keeps the autopilot's state, such as the relay's lock, out of git, so the main folder stays clean for the kit's checks.";

function gitignoreLines(added) {
  if (added.length === 0) return [];
  const reasons = [...(added.some((line) => line !== STATE_LINE) ? [SEE_TEAM] : []), ...(added.includes(STATE_LINE) ? [IGNORE_STATE] : [])];
  return [`${reasons.join(' ')} Nothing else of the project changes:`, '', ...added.map((line) => `- ${code(line)}`)];
}

export const section = (title, lines) => (lines.length === 0 ? [] : ['', `### ${title}`, '', ...lines]);

function asideSentence(spec) {
  const regression = regressionBullet(spec?.regression) === null ? '' : ', and the Regression section with the rule the owner chose';
  return `The project keeps its own \`CLAUDE.md\`, and it stays byte for byte. The team's language rules went to \`.claude/CLAUDE.md\`, which Claude Code reads beside it: the Language section of the team's rules and the rule on where user-visible text lives${regression}. The other sections the creator writes into a team's \`CLAUDE.md\` are not applied.`;
}

export function proposalBody({ spec, build, form }) {
  const name = spec?.project?.name ?? 'the project';
  const lines = [
    '## What changed',
    '',
    `The team of agents of ${name}, built by the autopilot creator from the owner's answers: the agents of \`.claude/agents/\` with the settings, the rules of the work in \`CLAUDE.md\`, the workflow docs of \`docs/workflow/\` and \`docs/ops/\`, the issue and pull request templates, the configuration of the autopilot kit and the roadmap server of \`.mcp.json\`. Nothing of the product is changed.`,
    ...(spec ? section('The roles', roleLines(spec)) : []),
    ...section('Choices not taken', (spec?.notTaken ?? []).map(({ choice, reason }) => `- ${choice}: ${phrase(reason)}.`)),
    ...section('Files the project already had, kept as they are', (build?.kept ?? []).map((path) => `- ${code(path)}`)),
    ...section("The team's language rules beside the project's CLAUDE.md", (build?.written ?? []).includes('.claude/CLAUDE.md') ? [asideSentence(spec)] : []),
    ...section('Lines added to `.gitignore`', gitignoreLines(build?.gitignoreAdded ?? [])),
    ...(build?.readme === 'body' && spec?.readme ? section('Suggested README additions', [spec.readme]) : []),
    ...(spec ? section('Registering the project in the autopilot service', registration(spec)) : []),
    '',
    '## Why',
    '',
    spec ? `${spec.project.summary} The owner answered the creator's questions at the ${spec.owner.level} level, in ${spec.owner.language}, and asked for the questions of the team to reach them ${spec.owner.channel === 'bot' ? 'in the Telegram bot' : 'in the chat'}. ${spec.owner.merges}.` : 'The owner asked for a team of agents for the project.',
    '',
    '## How verified',
    '',
    '- The build checked the configuration with the autopilot kit\'s own loader before it wrote a file.',
    formLine(form),
    '',
    '## Next',
    '',
    '- The owner reads the roles and the rules and merges this pull request, or sends it back with what to change.',
    "- Then the creator's setup step takes or creates the board, opens a second pull request with the autopilot kit and files the first tasks, with the owner; with the bot channel its registration step hands the block above again with the board's number.",
  ];
  return `${lines.join('\n')}\n`;
}
