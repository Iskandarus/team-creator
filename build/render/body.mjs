// The description of the pull request that proposes a team, from its spec and what the build did.

import { boardKind, setsUpBoard } from '../../setup/install/steps.mjs';
import { shippedProfile } from '../../setup/kit-check/profile/shipped.mjs';
import { GITIGNORE_LINES, opensPlace } from '../gitignore.mjs';
import { regressionBullet } from '../spec/regression.mjs';
import { UX_PROFILE } from './files.mjs';
import { settingLines } from '../spec/settings.mjs';
import { addProjectLines } from './add-project.mjs';
import { codes, spoken } from './context.mjs';
import { leftOutSectionLines } from './permissions/left-out.mjs';
import { heavyRunLines } from './kit/heavy-runs.mjs';
import { checkedBefore, formLine, kitLines, nextLine, proposedKit, questionsPlace, writtenFiles } from './kit/proposal.mjs';

const code = (text) => `\`${text}\``;
const phrase = (text) => text.trim().replace(/\.$/, '');

/** The lines of the section `The roles`, without the testers of the spec when the kit has none. */
export function roleLines(spec, kit) {
  const roles = Object.entries(spec.roles ?? {}).map(([name, role]) => `- ${code(name)} (${role.folders.map(code).join(', ')}): ${phrase(role.duties)}. Why: ${phrase(role.reason)}.`);
  const testers = Object.entries(kit.has.testers ? spec.testers ?? {} : {}).map(([name, tester]) => `- ${code(name)} (${code(tester.level)}): ${phrase(tester.duties)}. Why: ${phrase(tester.reason)}.`);
  return [...roles, '- `test-designer`, `reviewer` and `fixer`: every team has them, so the cases come before the work, a reader other than the author reviews it, and a round of mechanical findings costs little.', ...testers];
}

const PREVIEW = "Not to paste yet: after the merge the creator's setup takes or creates the board, and its registration step hands this block again with the board's number, the one to paste. This one shows what the registration will ask.";
const PREVIEW_NO_BOARD = "Not to paste yet: after the merge and the creator's setup, its registration step hands this block again, the one to paste. This one shows what the registration will ask.";

/** The section on the registration of `spec` for a kit whose board kind, as `boardKind` answers it, is `board`. */
function registration(spec, board) {
  if (spec.owner?.channel !== 'bot') return addProjectLines(spec, board);
  return [setsUpBoard(board) ? PREVIEW : PREVIEW_NO_BOARD, '', ...addProjectLines(spec, board)];
}

const SEE_TEAM = "The project's `.gitignore` ignores `.claude/*`; the lines for `.claude/` let git see the team's files there.";
const seeKit = (lines) => `${spoken(codes(lines))} ${lines.length === 1 ? 'lets' : 'let'} git see the files of the kit there, which the setup installs.`;
const ignoreState = ({ own }) => `\`.autopilot/\` keeps the autopilot's state${own.relay ? ", such as the relay's lock," : ''} out of git, so the main folder stays clean for the kit's checks.`;

/** Why the line `folder` is there; one the kit of the team does not name comes from a build on an earlier kit. */
function stateReason(folder, kit) {
  const { isDefault, state } = kit;
  if (!state.includes(folder)) return `${code(folder)} keeps the state of the kit an earlier build was made for out of git.`;
  return isDefault ? ignoreState(kit) : `${code(folder)} keeps the state of the kit's runs out of git.`;
}

function gitignoreLines(added, kit) {
  if (added.length === 0) return [];
  const folders = added.filter((line) => !opensPlace(line));
  const team = added.filter((line) => GITIGNORE_LINES.includes(line));
  const places = added.filter((line) => opensPlace(line) && !team.includes(line));
  const reasons = [...(team.length > 0 ? [SEE_TEAM] : []), ...(places.length > 0 ? [seeKit(places)] : []), ...folders.map((folder) => stateReason(folder, kit))];
  return [`${reasons.join(' ')} Nothing else of the project changes:`, '', ...added.map((line) => `- ${code(line)}`)];
}

export const section = (title, lines) => (lines.length === 0 ? [] : ['', `### ${title}`, '', ...lines]);

/** The section on the checks of `spec` the settings leave out. */
export const leftOutSection = (spec) => section('The checks the settings do not allow', leftOutSectionLines(spec));

/** The section on the settings of the kit `spec` gives, after `build`. */
export const settingsSection = (spec, build) => section('The settings the owner chose', spec ? settingLines(spec, build) : []);

/** The section on where the heavy checks of `spec` run after `build`, on the kit of `profile`. */
export const heavyRunsSection = (spec, build, profile) => section('Where the heavy checks run', spec ? heavyRunLines(spec, build, profile) : []);

/** The section on the kit: the version `build` read, and on a kit that is not the default one the commit it read it at and what it did with the kit's own configuration; `inEdit` for the proposal of an edit. */
export const kitSection = (spec, kit, build, inEdit = false) => section('The kit', kitLines(kit, Object.keys(spec?.testers ?? {}), build, inEdit));

function asideSentence(spec, kit) {
  const regression = regressionBullet(spec?.regression) === null ? '' : ', and the Regression section with the rule the owner chose';
  const kitFiles = kit.has.update ? `${regression === '' ? ', and' : ','} the Kit files section with the rule on a change the project needs in a kit file` : '';
  return `The project keeps its own \`CLAUDE.md\`, and it stays byte for byte. The team's language rules went to \`.claude/CLAUDE.md\`, which Claude Code reads beside it: the Language section of the team's rules and the rule on where user-visible text lives${kitFiles}${regression}. The other sections the creator writes into a team's \`CLAUDE.md\` are not applied.`;
}

export function proposalBody({ spec, build, form, profile = shippedProfile() }) {
  const name = spec?.project?.name ?? 'the project';
  const kit = proposedKit(profile);
  const lines = [
    '## What changed',
    '',
    `The team of agents of ${name}, built by the autopilot creator from the owner's answers: ${writtenFiles(kit, build?.kept, (build?.written ?? []).includes(UX_PROFILE) ? UX_PROFILE : null)}. Nothing of the product is changed.`,
    ...(spec ? section('The roles', roleLines(spec, kit)) : []),
    ...kitSection(spec, kit, build),
    ...leftOutSection(spec),
    ...settingsSection(spec, build),
    ...heavyRunsSection(spec, build, profile),
    ...section('Choices not taken', (spec?.notTaken ?? []).map(({ choice, reason }) => `- ${choice}: ${phrase(reason)}.`)),
    ...section('Files the project already had, kept as they are', (build?.kept ?? []).map((path) => `- ${code(path)}`)),
    ...section('Settings the kit needs', (build?.kitSettings ?? []).map(({ path, value }) => `- ${code(path)}: ${code(JSON.stringify(value))}`)),
    ...section("The team's language rules beside the project's CLAUDE.md", (build?.written ?? []).includes('.claude/CLAUDE.md') ? [asideSentence(spec, kit)] : []),
    ...section('Lines added to `.gitignore`', gitignoreLines(build?.gitignoreAdded ?? [], kit)),
    ...(build?.readme === 'body' && spec?.readme ? section('Suggested README additions', [spec.readme]) : []),
    ...(spec && kit.own.ask ? section('Registering the project in the autopilot service', registration(spec, boardKind(profile, kit))) : []),
    '',
    '## Why',
    '',
    spec ? `${spec.project.summary} The owner answered the creator's questions at the ${spec.owner.level} level, in ${spec.owner.language}, and asked for the questions of the team to reach them ${questionsPlace(kit, spec.owner.channel)}. ${spec.owner.merges}.` : 'The owner asked for a team of agents for the project.',
    '',
    '## How verified',
    '',
    `- The build ${checkedBefore(kit)} before it wrote a file.`,
    formLine(form, kit),
    '',
    '## Next',
    '',
    '- The owner reads the roles and the rules and merges this pull request, or sends it back with what to change.',
    nextLine(kit),
  ];
  return `${lines.join('\n')}\n`;
}
