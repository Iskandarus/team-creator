// The commits of a proposal and of one of an edit: the paths of each and its message, by what the kit of the team has.

import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { GITIGNORE_LINES, opensPlace } from '../../gitignore.mjs';
import { spoken } from '../context.mjs';
import { configFileOf } from './config/file.mjs';
import { proposedKit } from './proposal.mjs';

/** The files at the root that hold the configuration, and what each is. */
const CONFIG_PARTS = { 'autopilot.config.json': 'the autopilot kit configuration', '.mcp.json': 'the roadmap server' };
const CONFIG_PATHS = Object.keys(CONFIG_PARTS);
const DOC_PATHS = ['docs/workflow/', 'docs/ops/', 'docs/ux/'];

const SEE_TEAM = "Let git see the team's files under .claude/\n\nThe project's .gitignore ignores .claude/*, so the agents, the settings\nand the creator's record are made visible to git by name";
const NOTHING_ELSE = '; nothing else\nof .claude/ is.';
const SEE_KIT = "Let git see the kit's files under .claude/";
const IGNORE_STATE = "Ignore the autopilot's state folder .autopilot/\n\nThe relay keeps its lock in .autopilot/ of the main folder, and the\nkit's start and baseline need that folder clean.";
const ALSO_STATE = "It also ignores .autopilot/, where the relay keeps its lock, since the\nkit's start and baseline need the main folder clean.";
const IGNORE_RUNS = "Ignore the autopilot's state folder .autopilot/\n\nThe kit keeps the state of its runs in .autopilot/ of the main folder,\nand its start and baseline need that folder clean.";
const ALSO_RUNS = "It also ignores .autopilot/, where the kit keeps the state of its runs,\nsince the kit's start and baseline need the main folder clean.";
const DEFAULT_DOCS = 'The team, the autopilot stages, the test case rules, the testers, the\nrun journal, the relay and the service, as the kit skills link to them.';
const DEFAULT_DOCS_NO_RELAY = 'The team, the autopilot stages, the test case rules, the testers, the\nrun journal and the service, as the kit skills link to them.';

const OTHER_DOCS = 'The team, its stages and the test case rules, as CLAUDE.md and the\nagents link to them.';
const PULL_REQUESTS = 'Every pull request of the team follows it.';
const ISSUE_TEMPLATES = '.github/ISSUE_TEMPLATE/';

const ignoreFolders = (folders) => (folders.length === 1
  ? `Ignore the kit's state folder ${folders[0]}\n\nThe kit keeps the state of its runs there, and git must not hold it.`
  : `Ignore the kit's state folders\n\nThe kit keeps the state of its runs in ${spoken(folders)},\nand git must not hold it.`);

const alsoFolders = (folders) => `It also ignores ${spoken(folders)}, where the kit keeps the state\nof its runs.`;

/** The messages on the state folders of the kit an earlier build was made for, alone and after others. */
const ignoreEarlier = (folders) => `Ignore the state folder${folders.length === 1 ? '' : 's'} ${spoken(folders)}\n\nThe kit an earlier build was made for keeps the state of its runs there,\nand git must not hold it.`;
const alsoEarlier = (folders) => `It also ignores ${spoken(folders)}, where the kit an earlier build\nwas made for keeps the state of its runs.`;

/** The messages on the lines `folders` for a kit, alone and after others. */
function stateMessages(folders, { isDefault, state, own }) {
  if (folders.some((folder) => !state.includes(folder))) return { alone: ignoreEarlier(folders), also: alsoEarlier(folders) };
  if (isDefault) return own.relay ? { alone: IGNORE_STATE, also: ALSO_STATE } : { alone: IGNORE_RUNS, also: ALSO_RUNS };
  return { alone: ignoreFolders(folders), also: alsoFolders(folders) };
}

const seeKit = (lines) => `${spoken(lines)} ${lines.length === 1 ? 'lets' : 'let'} git see\nthe files of the kit there, which the setup installs.`;

/** What the commit says of the lines for .claude/, those of the `team` and those of the kit's `places`. */
function seeing(team, places) {
  if (places.length === 0) return `${SEE_TEAM}${NOTHING_ELSE}`;
  return `${team.length === 0 ? SEE_KIT : `${SEE_TEAM}.`}\n\n${seeKit(places)}`;
}

/** The message of the commit that adds the lines `added` to .gitignore. */
function gitignoreMessage(added, kit) {
  const folders = added.filter((line) => !opensPlace(line));
  const { alone, also } = stateMessages(folders, kit);
  if (folders.length === added.length && folders.length > 0) return alone;
  const team = added.filter((line) => GITIGNORE_LINES.includes(line));
  const visible = seeing(team, added.filter((line) => opensPlace(line) && !team.includes(line)));
  if (folders.length === 0) return visible;
  return `${visible}\n\n${also}`;
}

/** What the kit reads of the files at `CONFIG_PATHS`, as one phrase; empty for neither. */
const configNames = ({ own, roadmapServer }) => spoken([...(own.config ? [CONFIG_PARTS['autopilot.config.json']] : []), ...(roadmapServer ? [CONFIG_PARTS['.mcp.json']] : [])]);

const SERVER = 'The server of the autopilot service, for the sessions of the team.';

function newConfig(kit) {
  const names = configNames(kit);
  if (names === '') return [];
  return [{ paths: CONFIG_PATHS, message: `Add ${names}\n\n${kit.own.config ? 'The roles, checks, test case folders and form rules the kit reads.' : SERVER}` }];
}

function removedConfig(gone, changed) {
  const named = (paths) => spoken(paths.map((path) => CONFIG_PARTS[path]));
  const updated = CONFIG_PATHS.filter((path) => changed.includes(path) && !gone.includes(path));
  const update = updated.length === 0 ? '' : ` and update ${named(updated)}`;
  return `Remove ${named(gone)}${update}\n\nThe kit of the team, as the new spec describes it, does not use\n${named(gone)}.`;
}

function editedConfig(kit, deleted, changed) {
  const gone = CONFIG_PATHS.filter((path) => deleted.includes(path));
  if (gone.length > 0) return removedConfig(gone, changed);
  const names = configNames(kit);
  if (names === '') return 'Remove the configuration of the kit before\n\nThe kit of the team does not read it.';
  return `Update ${names}\n\n${kit.own.config ? 'The roles, checks and form rules of the new spec, on the same board.' : SERVER}`;
}

const ADD_KIT_CONFIG = "Add the configuration of the kit\n\nThe values of the kit's own configuration that the owner's answers\ngive; the kit's other values stay as it has them.";
const UPDATE_KIT_CONFIG = "Update the configuration of the kit\n\nThe values of the new spec in the kit's own configuration, written\nonly where the project left the file as the creator wrote it.";
const REMOVE_KIT_CONFIG = 'Remove the configuration of the kit\n\nThe kit of the team, as the new spec describes it, no longer reads\nits configuration from there.';
const MOVE_KIT_CONFIG = "Move the configuration of the kit\n\nThe kit of the team, as the new spec describes it, reads its own\nconfiguration from another file.";

const coveredBy = (groups, path) => groups.some(({ paths }) => paths.some((prefix) => (prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix)));

/** The commit of the kit's own configuration of a new team, none for a kit without one. */
function newKitConfig(profile) {
  const file = configFileOf(profile);
  return file === null ? [] : [{ paths: [file.path], message: ADD_KIT_CONFIG }];
}

/** The commit of the kit's own configuration of an edit, with the files of the team no other of its `groups` holds that the edit removed, since only an earlier configuration of the kit is such a file. */
function editedKitConfig(profile, deleted, changed, groups) {
  const path = configFileOf(profile)?.path;
  const gone = deleted.filter((item) => item !== path && !coveredBy(groups, item));
  const updated = path !== undefined && changed.includes(path);
  const message = gone.length === 0 ? UPDATE_KIT_CONFIG : updated ? MOVE_KIT_CONFIG : REMOVE_KIT_CONFIG;
  return { paths: [...(path === undefined ? [] : [path]), ...gone], message };
}

/** The commits of a new team whose build added the lines `added` to .gitignore, on the kit of `profile`. */
export function teamCommits(added, profile = shippedProfile()) {
  const kit = proposedKit(profile);
  return [
    { paths: ['.gitignore'], message: gitignoreMessage(added, kit) },
    { paths: ['.claude/'], message: "Add the team's agents and its Claude Code settings\n\nEach role of the team spec gets its agent, beside the test designer,\nthe reviewer and the fixer every team has, and the creator's record\nholds the hash of every file it wrote." },
    { paths: ['CLAUDE.md'], message: 'Add the rules of the work in CLAUDE.md\n\nThe rules and traps every chat and agent of the project reads first.' },
    { paths: DOC_PATHS, message: `Add the workflow docs of the team\n\n${kit.isDefault ? (kit.own.relay ? DEFAULT_DOCS : DEFAULT_DOCS_NO_RELAY) : OTHER_DOCS}` },
    { paths: ['.github/'], message: kit.inIssues ? 'Add the issue and pull request templates\n\nEvery task and every pull request of the team follows them.' : `Add the pull request template\n\n${PULL_REQUESTS}` },
    ...newConfig(kit),
    ...newKitConfig(profile),
    { paths: ['README.md'], message: 'Add a README that says what the project is\n\nThe repository had no file yet.' },
  ];
}

function editedTemplates({ inIssues }, deleted) {
  if (inIssues) return 'Update the issue and pull request templates\n\nEvery task and every pull request of the team follows them.';
  if (deleted.some((path) => path.startsWith(ISSUE_TEMPLATES))) return 'Update the pull request template and remove the issue templates\n\nEvery pull request of the team follows the template, and the tasks of\nits kit are not GitHub issues.';
  return `Update the pull request template\n\n${PULL_REQUESTS}`;
}

/** The commits of an edit of a team on the kit of `profile` that removed the files `deleted` and changed the files `changed`, the removed ones among them; each group stands for every kit, since an edit may remove a file the kit before had. */
export function editCommits(profile = shippedProfile(), deleted = [], changed = []) {
  const kit = proposedKit(profile);
  const groups = [
    { paths: ['.claude/'], message: "Update the team's agents, its settings and the creator's record\n\nThe agents of the new spec, and the record of what the creator wrote,\nso the next edit tells the creator's files from the project's." },
    { paths: ['CLAUDE.md'], message: 'Update the rules of the work in CLAUDE.md\n\nThe rules of the new spec, written only where the project left the\nfile as the creator wrote it.' },
    { paths: DOC_PATHS, message: `Update the workflow docs of the team\n\n${kit.isDefault ? 'The roles and testers of the new spec in the docs the kit skills\nlink to.' : OTHER_DOCS}` },
    { paths: ['.github/'], message: editedTemplates(kit, deleted) },
    { paths: CONFIG_PATHS, message: editedConfig(kit, deleted, changed) },
  ];
  return [...groups, editedKitConfig(profile, deleted, changed, groups)];
}
