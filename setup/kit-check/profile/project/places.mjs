// The places of a project the team keeps its files in, compared the way Windows folds names: the team's own, where a kit never writes, the personal files of Claude Code, which no kit writes, the shared files every agent reads, which a kit may write, and the places the build writes; judged for a file a kit writes and for a folder a kit is copied into, beside the plain names a copy may write.

import { CONFIG_FILE } from '../../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { LOCK_FILE, TEAM_RECORD } from '../../../../.kit/kit/scripts/autopilot/kit/project.mjs';

/** The folders whose files are the team's, as a state folder of a kit may not hide them. */
export const TEAM_FOLDERS = ['.claude/agents/', '.github/', '.github/issue_template/', 'docs/workflow/', 'docs/workflow/autopilot/', 'docs/ops/', 'docs/cases/', 'docs/ux/platforms/'];

/** The team's files in a folder that is otherwise the project's own. */
export const TEAM_FILES = ['docs/ux/profile.md', 'docs/ux/rules.md'];

/** `path` as Windows takes it: each part without its trailing dots and spaces, folded past what any file system folds for case and Unicode form. */
export const folded = (path) => path.normalize('NFC').split('/').map((part) => part.replace(/[. ]+$/, '')).join('/').toUpperCase().toLowerCase().normalize('NFC');

const ANOTHER_NAME = /[^ -~]|[. ]$|~\d|[:\\]/;
const DEVICE = /^(con|prn|aux|nul|conin\$|conout\$|com\d|lpt\d) *(\..*)?$/i;

/** Whether the path part `part` is a device name of Windows, any case, followed by any spaces and then nothing or a dot and anything, as git for Windows refuses it. */
export const isDevice = (part) => DEVICE.test(part);

/** Whether every part of `path` names itself on every file system: printable ASCII, and none Windows reads as another name (a trailing dot or space, a short name with `~`, a stream after `:`, a backslash, a device). */
export const plainParts = (path) => !path.split('/').some((part) => ANOTHER_NAME.test(part) || isDevice(part));

const TEAM = { files: ['claude.md', CONFIG_FILE.toLowerCase()], folders: ['.claude/agents/'], kept: ['.claude', '.claude/agents'] };
const LOCAL = { files: ['.claude/settings.local.json', 'claude.local.md'], folders: [] };
const SHARED = { files: ['.claude/claude.md', '.mcp.json'], folders: ['.claude/rules/'] };
const BUILT = { files: ['.claude/settings.json', '.gitignore', LOCK_FILE, TEAM_RECORD, ...TEAM_FILES], folders: ['.github/', 'docs/workflow/', 'docs/ops/', 'docs/cases/', 'docs/ux/platforms/'] };

const atOrUnder = (low, file) => low === file || low.startsWith(`${file}/`);

/** Whether the folded `low` lies at or under a file of `place`, or under one of its folders. */
const inPlace = (low, place) => place.files.some((file) => atOrUnder(low, file)) || place.folders.some((folder) => low.startsWith(folder));

/** Whether the folded `low` is a folder on the way to a folder or a file of `place`, which a file there would block. */
const onTheWay = (low, place) => [...place.folders, ...place.files].some((path) => folded(path).startsWith(`${low}/`));

/** What the file a kit writes at `path` is: `team`, `local`, `shared`, `built`, or `none` for a file apart from them all. */
export function placeOf(path) {
  const low = folded(path);
  if (TEAM.kept.includes(low) || inPlace(low, TEAM)) return 'team';
  if (inPlace(low, LOCAL)) return 'local';
  if (SHARED.files.includes(low) || SHARED.folders.some((folder) => low.startsWith(folder))) return 'shared';
  if (inPlace(low, BUILT) || onTheWay(low, BUILT)) return 'built';
  return 'none';
}

/** Whether `path` lies under a shared file, as if that file were a folder. */
export const underSharedFile = (path) => SHARED.files.some((file) => folded(path).startsWith(`${file}/`));

const FOLDER_PLACES = [...TEAM.folders, ...BUILT.folders, ...[...TEAM.files, ...LOCAL.files, ...SHARED.files, ...BUILT.files].map((file) => `${file}/`)];

/** Whether the folder `folder`, with a slash at its end, lies at, in or over a place of the team, of the build or of the personal files, or at or under a shared file; a folder under .claude/rules/ is taken. */
export function onTeamPlace(folder) {
  const low = folded(folder);
  return FOLDER_PLACES.some((place) => low.startsWith(place) || place.startsWith(low));
}

/** Whether `path` lies where a kit's own installer never writes: the team's places, .claude and .claude/agents among them when they are no folder. */
export const teamPlace = (path) => placeOf(path) === 'team';

/** Whether `path` lies at or under a personal file of Claude Code: .claude/settings.local.json or CLAUDE.local.md. */
export const localPlace = (path) => placeOf(path) === 'local';

/** Whether `path` is a file every agent of the team reads as instructions, rules or MCP servers: .claude/CLAUDE.md, one under .claude/rules/ or .mcp.json. */
export const sharedPlace = (path) => placeOf(path) === 'shared';

/** Compares two paths by their code points, as their UTF-8 bytes sort. */
export const byCodePoint = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/** The shared files among the paths a kit wrote, `files` it created and tracked files it `changed`, in code-point order. */
export const sharedWritten = (files = [], changed = []) => [...new Set([...files, ...changed].filter(sharedPlace))].sort(byCodePoint);
