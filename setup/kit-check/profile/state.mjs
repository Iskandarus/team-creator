// The folders of a project in which a kit keeps the state of its runs: what each may be, since it becomes a line of the project's .gitignore.

import { LACKS } from './capabilities.mjs';
import { isGitFolder } from './items.mjs';

const PART = String.raw`\.?[A-Za-z0-9_][A-Za-z0-9._-]*`;
const FOLDER = new RegExp(`^${PART}/(?:${PART}/)?$`);

const TEAM_FOLDERS = ['.claude/agents/', '.github/', '.github/issue_template/', 'docs/workflow/', 'docs/workflow/autopilot/', 'docs/ops/', 'docs/cases/'];
const LISTS = ['tasks', 'roadmap'];

const FORM = 'must be a folder of letters, digits, dots, dashes and underscores, with a slash at its end';
const OF_THE_TEAM = 'is a folder the team keeps its files in';
const ofTheLists = (key) => `holds a file the profile names under ${key}, which git must hold`;

const foldersOf = (path) => path.toLowerCase().split('/').slice(0, -1);

/** Whether git ignores `path` in a project whose .gitignore holds the line `folder`: one part matches at any depth, two match from the root alone. */
export function hides(folder, path) {
  const [parts, folders] = [folder, path].map(foldersOf);
  return parts.length === 1 ? folders.includes(parts[0]) : parts.every((part, index) => folders[index] === part);
}

/** Whether the state folder `folder` hides the folder `owned` of a role or lies in it. */
export function covers(folder, owned) {
  const plain = [...owned.split('/').filter((part) => part !== '' && part !== '.'), ''].join('/');
  const outer = foldersOf(plain);
  return hides(folder, plain) || (outer.length > 0 && outer.every((part, index) => foldersOf(folder)[index] === part));
}

const isFolder = (value) => typeof value === 'string' && FOLDER.test(value) && !value.split('/').some(isGitFolder);

const ofTheTeam = (folder) => TEAM_FOLDERS.some((team) => hides(folder, team) || folder.toLowerCase().startsWith(team));

const namesHidden = (folder, capability) => capability !== LACKS && capability.files.some(({ path }) => hides(folder, path));

/** Why `value` cannot be a state folder of a kit with `capabilities`, as `validProfile` reads them; undefined when it can. */
export function stateProblem(value, capabilities) {
  if (!isFolder(value)) return FORM;
  if (ofTheTeam(value)) return OF_THE_TEAM;
  const key = LISTS.find((name) => namesHidden(value, capabilities[name]));
  return key === undefined ? undefined : ofTheLists(key);
}
