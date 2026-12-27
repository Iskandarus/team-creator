// Refuses a profile that contradicts the rest of its spec or itself, by the field and never with a value, before its kit is fetched (references/kit-contract.md).

import { UX_RULES, itemsByKey, itemsOf } from '../../../setup/kit-check/profile/capabilities.mjs';
import { atProjectPaths } from '../../../setup/kit-check/profile/project/into.mjs';
import { covers, hides } from '../../../setup/kit-check/profile/state.mjs';
import { isTakenField } from '../../../setup/kit-check/settings/table.mjs';
import { configFileOf } from '../../render/kit/config/file.mjs';
import { standsInProject } from '../../render/kit/form-check.mjs';
import { kitOf } from '../../render/kit/value.mjs';
import { refuse } from '../fields.mjs';
import { textsOf } from '../refuse/task-references.mjs';

const SKILL = 'scripts/autopilot/skill.mjs';
const BOT = /\b(?:bot|telegram)\b/i;

/** The fields of a spec only some described kits have a use for. */
export const BY_KIT = ['service', 'worktrees'];

function refuseCharacters(raw, { maxCodePoint }) {
  for (const { text, field } of textsOf(raw, 'kit.profile')) {
    if ([...text].some((character) => character.codePointAt(0) > maxCodePoint)) refuse(field, 'holds a character past form.maxCodePoint: write it with keyboard characters, leave it out, or loosen the limit');
  }
}

function refuseStateOfRoles(state, roles) {
  for (const [index, folder] of state.entries()) {
    const role = roles.find(({ folders }) => folders.some((owned) => covers(folder, owned)));
    if (role) refuse(`kit.profile.state[${index}]`, `covers a folder of roles.${role.name}, whose work would stay out of git`);
  }
}

const FILE_PATH = 'kit.profile.capabilities.config.file.path';

const plainParts = (folder) => folder.toLowerCase().split('/').filter((part) => part !== '' && part !== '.');

const liesInFolder = (path, owned) => plainParts(owned).every((part, index) => plainParts(path)[index] === part);

function refuseConfigFile(file, state, roles) {
  if (file === null) return;
  const role = roles.find(({ folders }) => folders.some((owned) => liesInFolder(file.path, owned)));
  if (role) refuse(FILE_PATH, `lies in a folder of roles.${role.name}, and the configuration of the kit is the team's and not a role's`);
  const index = state.findIndex((folder) => hides(folder, file.path));
  if (index !== -1) refuse(`kit.profile.state[${index}]`, 'hides a file the profile names, which git must hold');
}

function refuseParts({ capabilities }, { own, lacks }) {
  if (own.testTake && lacks.worktrees) refuse('kit.profile.capabilities.testers', 'names a step that works in the worktree of a task, and the kit has no worktrees');
  if (own.config !== own.form) refuse('kit.profile.capabilities.config', 'and formCheck go together in the default kit: its loader needs the form check, and the form check reads what the loader loads');
  if (!own.config && itemsOf(capabilities.start).some(({ path }) => path === SKILL)) refuse('kit.profile.capabilities.start', 'names the steps of the default kit, which read the file of its loader, and config does not name that loader');
}

/** Refuses a field for the UX answers that `autopilot.config.json` holds for the team already, which they would overwrite. */
function refuseUxSettings({ capabilities }, { own }) {
  if (!own.config) return;
  const [name] = Object.entries(capabilities[UX_RULES]?.settings ?? {}).find(([, field]) => isTakenField(field)) ?? [];
  if (name !== undefined) refuse(`kit.profile.capabilities.${UX_RULES}.settings.${name}`, "is a field the team's own answers fill");
}

function refuseBot({ channel, merges }) {
  if (channel === 'bot') refuse('owner.channel', 'is bot, and the kit of the team cannot ask the owner outside the chat: say chat');
  if (BOT.test(merges)) refuse('owner.merges', 'names a bot, which the kit of the team does not have: say how the owner merges without it, as "The owner merges every pull request, squash only"');
}

function refuseHiddenFiles(state, { capabilities, beyond, install }) {
  const named = [...itemsByKey(capabilities).flatMap(({ items }) => items), ...beyond.map(({ held }) => held), ...install.files, ...install.seeds];
  const index = state.findIndex((folder) => named.some(({ path }) => hides(folder, path)));
  if (index !== -1) refuse(`kit.profile.state[${index}]`, 'hides a file the profile names, which git must hold');
}

const liesIn = ({ path }, folder) => folder.kind === 'folder' && path.startsWith(folder.path);

function refuseNotCopied({ capabilities, beyond, install }) {
  const isCopied = (held) => install.files.some((item) => held.path === item.path || liesIn(held, item) || liesIn(item, held));
  const uncopied = itemsByKey(capabilities).find(({ items }) => !items.every(isCopied));
  if (uncopied !== undefined) refuse(`kit.profile.capabilities.${uncopied.key}`, 'is held by a file kit.profile.install.files does not copy');
  const index = beyond.findIndex(({ held }) => !isCopied(held));
  if (index !== -1) refuse(`kit.profile.beyond[${index}].held`, 'is a file kit.profile.install.files does not copy');
}

function refuseMissing({ own, has }, { service, worktrees }) {
  if (service === null && (own.config || own.ask)) refuse('service', 'is missing');
  if (worktrees === undefined && (own.config || has.worktrees)) refuse('worktrees', 'is missing');
}

/** Refuses the default loader on a kit without a board, since the loader reads the number of the board and the setup would make none. */
function refuseLoaderWithoutBoard({ own, lacks }) {
  if (own.config && lacks.board) refuse('kit.profile.capabilities.config', 'names the loader of the default kit, which reads the number of its board, and the kit has no board');
}

/** Refuses the first contradiction between `profile`, read from `raw`, and its `spec` as read, or between two parts of it, each read at its paths in the project but for what a copy copies, then a field of `BY_KIT` the spec leaves out although the kit has a use for it, and last the default loader on a kit without a board. */
export function refuseMisfit(profile, raw, spec) {
  const kit = kitOf(profile);
  const state = raw.state ?? [];
  refuseCharacters(raw, spec.form);
  refuseStateOfRoles(state, spec.roles);
  refuseConfigFile(configFileOf(profile), state, spec.roles);
  const placed = atProjectPaths(profile);
  refuseParts(placed, kit);
  refuseUxSettings(profile, kit);
  if (kit.lacks.ownerQuestions) refuseBot(spec.owner);
  if (standsInProject(profile.install)) refuseHiddenFiles(state, placed);
  if (profile.install.way === 'copy') refuseNotCopied(profile);
  refuseMissing(kit, spec);
  refuseLoaderWithoutBoard(kit);
}
