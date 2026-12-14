// What the proposal of a team and the one of its edit say of the team's kit, worked out from the profile of that kit.

import { isDeepStrictEqual } from 'node:util';
import { LACKS } from '../../../setup/kit-check/profile/capabilities.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { codes, spoken } from '../context.mjs';
import { kitOf } from './value.mjs';

const namesOf = (texts) => spoken(codes([...new Set(texts)]));

const filesOf = (capability) => (capability === LACKS ? [] : capability.files.map(({ path }) => path));

/** The `kit` value of `kitOf` with what only a proposal reads: whether it is the default kit as the creator ships it, its source and pin, its state folders, and the files of a configuration of its own. */
export function proposedKit(profile) {
  const { source, pin, state, capabilities } = profile;
  const kit = kitOf(profile);
  return {
    ...kit,
    isDefault: isDeepStrictEqual(profile, shippedProfile()),
    source,
    pin: pin.tag ?? pin.commit,
    state,
    configFiles: kit.own.config ? [] : filesOf(capabilities.config),
  };
}

function testersLeftOut(kit, names) {
  if (kit.has.testers || names.length === 0) return [];
  return [`- The kit has no testers, so ${namesOf(names)} ${names.length === 1 ? 'is' : 'are'} not in the team: the cases are proven by the tests the checks run.`];
}

/** The lines on a kit that is not the default one, for a team whose spec names `testers`; `commit` is the one the check of a kit named by a tag read. */
export function kitLines(kit, testers, commit) {
  if (kit.isDefault) return [];
  return [
    `- The team runs on the kit \`${kit.source}\` at \`${kit.pin}\`${commit === undefined ? '' : `, the commit \`${commit}\``}. A static check found in it everything its profile names, and none of its code was run.`,
    ...kit.formChecksAsked.map((run) => `- The settings do not allow \`${run}\` by themselves: an agent asks before it runs it.`),
    ...testersLeftOut(kit, testers),
    ...(kit.configFiles.length === 0 ? [] : [`- The kit's own configuration (${namesOf(kit.configFiles)}) is not written: whoever installs the kit sets it.`]),
  ];
}

/** The files of a new team, as one phrase. */
export const writtenFiles = ({ own, inIssues, roadmapServer }) => spoken([
  'the agents of `.claude/agents/` with the settings',
  'the rules of the work in `CLAUDE.md`',
  own.ask ? 'the workflow docs of `docs/workflow/` and `docs/ops/`' : 'the workflow docs of `docs/workflow/`',
  inIssues ? 'the issue and pull request templates' : 'the pull request template',
  ...(own.config ? ['the configuration of the autopilot kit'] : []),
  ...(roadmapServer ? ['the roadmap server of `.mcp.json`'] : []),
]);

/** Where the questions of the team reach an owner of this `channel`. */
export function questionsPlace({ own, others }, channel) {
  if (channel !== 'bot' || !(own.ask || others.ownerQuestions)) return 'in the chat';
  return own.ask ? 'in the Telegram bot' : `through the kit (${others.ownerQuestions})`;
}

/** What the build checked before it wrote a file. */
export const checkedBefore = ({ own }) => (own.config ? "checked the configuration with the autopilot kit's own loader" : 'checked the answers the team is made from');

/** The line of a proposal that gives the result `form` of the form check on its branch, or why no tool checked the form rules. */
export function formLine(form, kit) {
  if (kit.own.form) return `- The ${kit.isDefault ? "kit's form check" : "creator's own copy of the form check"} on this branch: ${form.trim().replace(/\.$/, '')}.`;
  if (kit.lacks.formCheck) return '- The form rules were not checked by a tool: the kit has no form check, so the author and the reviewer check them by reading.';
  return `- The form rules were not checked by a tool on this branch: the kit's own check, ${kit.others.formCheck}, runs once the kit is installed.`;
}

const DEFAULT_NEXT = "- Then the creator's setup step takes or creates the board, opens a second pull request with the autopilot kit and files the first tasks, with the owner; with the bot channel its registration step hands the block above again with the board's number.";

/** What follows the merge of a new team. */
export const nextLine = (kit) => (kit.isDefault ? DEFAULT_NEXT : `- Then the kit, \`${kit.source}\` at \`${kit.pin}\`, is installed in the project, and the team takes its first task from its task list.`);
