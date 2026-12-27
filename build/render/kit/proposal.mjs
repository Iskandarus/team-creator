// What the proposal of a team and the one of its edit say of the team's kit, worked out from the profile of that kit.

import { LACKS } from '../../../setup/kit-check/profile/capabilities.mjs';
import { atProjectPaths } from '../../../setup/kit-check/profile/project/into.mjs';
import { isOwnersKit } from '../../../setup/kit-check/profile/shipped.mjs';
import { codes, spoken } from '../context.mjs';
import { UX_PLATFORMS, UX_PROFILE, UX_RULES_FILE } from '../ux/files.mjs';
import { undeclared } from '../ux/tasks.mjs';
import { IN_REPOSITORY } from './named.mjs';
import { askedLine } from '../permissions/left-out.mjs';
import { configFileOf } from './config/file.mjs';
import { kitOf } from './value.mjs';

const namesOf = (texts, suffix = '') => spoken([...new Set(codes(texts).map((text) => `${text}${suffix}`))]);

const filesOf = (capability) => (capability === LACKS ? [] : capability.files.map(({ path }) => path));

/** The `kit` value of `kitOf` with what only a proposal reads: whether it is the default kit, the owner's installed by its manifest, its source and pin, its state folders, the files of a configuration of its own and the one of them the team gets. */
export function proposedKit(profile) {
  const { state } = profile;
  const { capabilities } = atProjectPaths(profile);
  const kit = kitOf(profile);
  return {
    ...kit,
    isDefault: isOwnersKit(profile.source) && profile.install.way === 'manifest',
    state,
    configFiles: kit.own.config ? [] : filesOf(capabilities.config),
    configFile: configFileOf(profile),
  };
}

function testersLeftOut(kit, names) {
  if (kit.has.testers || names.length === 0) return [];
  return [`- The kit has no testers, so ${namesOf(names)} ${names.length === 1 ? 'is' : 'are'} not in the team: the cases are proven by the tests the checks run.`];
}

/** The line on the kit's own configuration: the file the team gets, written or kept by `build`, or the files nobody writes. */
function configLines({ configFile: file, configFiles, inProject }, build) {
  if (file === null) return configFiles.length === 0 ? [] : [`- The kit's own configuration (${namesOf(configFiles, inProject ? '' : IN_REPOSITORY)}) is not written: whoever installs the kit sets it.`];
  const named = `- The kit's own configuration \`${file.path}\``;
  if (!(build?.kept ?? []).includes(file.path)) return [`${named} is written from the owner's answers${file.from === undefined ? '' : `, on the kit's own \`${file.from}\`, whose other values stay`}.`];
  return [`${named} is the project's and stays as it is${(build?.kitSettings ?? []).length === 0 ? '.' : ': the settings the team needs in it are under "Settings the kit needs".'}`];
}

const atCommit = (commit) => (commit === undefined ? '' : `, the commit \`${commit}\``);

/** The lines on the version of the kit `build` read, with what of its own description this creator left out, in a proposal of a new team or, `inEdit`, of an edit, which names the version only when it moves the team to it. */
function versionLines({ kit: version, kitLeftOut = [], kitMoved = false }, inEdit) {
  const installs = inEdit ? '.' : ', and the setup installs that version.';
  const head = inEdit && !kitMoved ? [] : [`- The team is written for the kit \`${version.source}\` at \`${version.tag}\`${atCommit(version.commit)}${installs}`];
  return [...head, ...(kitLeftOut.length === 0 ? [] : [`- Left out, since this creator does not know it: ${codes(kitLeftOut).join(', ')}.`])];
}

/** The lines on the kit of a team whose spec names `testers`, after `build`: the version it read, and on a kit that is not the default one, the commit the check of a kit its spec describes by a tag read. */
export function kitLines(kit, testers, build, inEdit = false) {
  const version = build?.kit === undefined ? [] : versionLines(build, inEdit);
  if (kit.isDefault) return version;
  const commit = build?.kitCommit;
  return [
    ...(build?.kit === undefined ? [`- The team runs on the kit \`${kit.source}\` at \`${kit.pin}\`${atCommit(commit)}. A static check found in it everything its profile names, and none of its code was run.`] : version),
    ...kit.formChecksAsked.map(askedLine),
    ...testersLeftOut(kit, testers),
    ...configLines(kit, build),
  ];
}

const NO_RULES = '- The kit declares no UX rules of its own: the UX report goes by the 3 main scenarios of `docs/ux/profile.md` on each platform.';

const noWay = (platforms) => `- The kit declares no way to check ${spoken(codes(platforms))}: the team finds a way and keeps it in \`${UX_PLATFORMS}\`.`;

/** The lines that tell the owner of a project with a UI, as `spec` says, that the kit brings no UX rules the team can read and which platforms it declares no way to check. */
export function uxRulesLines(spec, kit) {
  if (spec?.ui !== true) return [];
  const platforms = undeclared([...new Set(spec.ux.platforms)], kit);
  return [...(kit.uxRules === null ? [NO_RULES] : []), ...(platforms.length === 0 ? [] : [noWay(platforms)])];
}

/** The files of docs/ux/ among the paths `written`, each as a phrase. */
function uxPhrases(written) {
  const pages = written.some((path) => path.startsWith(UX_PLATFORMS));
  return [
    ...(written.includes(UX_PROFILE) ? [`the UX profile \`${UX_PROFILE}\``] : []),
    ...(written.includes(UX_RULES_FILE) ? [`the page for learned UX rules \`${UX_RULES_FILE}\``] : []),
    ...(pages ? [`the pages on checking a platform in \`${UX_PLATFORMS}\``] : []),
  ];
}

/** The files of a new team for `targets`, as one phrase, without the kit's own configuration when the project keeps its file as `kept` names it; `written` holds the paths the build wrote. */
export const writtenFiles = ({ own, inIssues, roadmapServer, configFile }, targets, { kept = [], written = [] } = {}) => spoken([
  ...targets.flatMap(({ phrases }) => phrases),
  own.ask ? 'the workflow docs of `docs/workflow/` and `docs/ops/`' : 'the workflow docs of `docs/workflow/`',
  inIssues ? 'the issue and pull request templates' : 'the pull request template',
  ...uxPhrases(written),
  ...(own.config ? ['the configuration of the autopilot kit'] : []),
  ...(roadmapServer ? ['the roadmap server of `.mcp.json`'] : []),
  ...(configFile === null || kept.includes(configFile.path) ? [] : [`the kit's own configuration \`${configFile.path}\``]),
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
