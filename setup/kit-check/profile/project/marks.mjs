// The marks of a kit profile: paths of a project that show the kit is installed there already, read as paths of the project and never looked for in the kit.

import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isGitFolder } from '../items.mjs';

const PART = String.raw`\.?[A-Za-z0-9_](?:[A-Za-z0-9._-]*[A-Za-z0-9_-])?`;
const PATH = new RegExp(`^${PART}(?:/${PART})*/?$`);
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
const LONGEST = 200;
const EXAMPLES = fileURLToPath(new URL('../../../../specs/kits/', import.meta.url));

export const MARK_PROBLEM = 'must be a plain path inside the project';

/** Whether `value` names one plain file, or a folder with a slash at its end, inside a project on every file system. */
const isMark = (value) => typeof value === 'string' && value.length <= LONGEST && PATH.test(value) && !value.split('/').some((part) => isGitFolder(part) || DEVICE.test(part));

/** The `marks` of a profile, `value`; `refuse(field, problem)` is the profile reader's own. */
export function marksOf(value, refuse) {
  if (!Array.isArray(value)) refuse('marks', 'must be a list');
  if (value.length === 0) refuse('marks', 'must name at least one path');
  value.forEach((mark, index) => {
    if (!isMark(mark)) refuse(`marks[${index}]`, MARK_PROBLEM);
  });
  return [...new Set(value)];
}

const isFolder = (mark) => mark.endsWith('/');

const holds = (tracked, mark) => (isFolder(mark) ? tracked.some((path) => path.startsWith(mark)) : tracked.includes(mark));

/** Whether every mark of `profile`, as `validProfile` reads it, is among the `tracked` paths of a project; false for a profile with none. */
export const marksTracked = (profile, tracked) => (profile.marks ?? []).length > 0 && profile.marks.every((mark) => holds(tracked, mark));

/** The folder whose files are the kit's for `mark`: the folder itself, the folder a file lies in, or none for a file at the root. */
function folderOf(mark) {
  if (isFolder(mark)) return mark;
  const at = mark.lastIndexOf('/');
  return at === -1 ? null : mark.slice(0, at + 1);
}

/** The `tracked` paths that are the files of a kit with `marks`: each mark and what lies in the folder of each. */
export function kitFilesOf(marks, tracked) {
  const folders = marks.map(folderOf).filter((folder) => folder !== null);
  return tracked.filter((path) => marks.includes(path) || folders.some((folder) => path.startsWith(folder)));
}

/** The example profiles of specs/kits/ by their name, each read by `read`. */
export const exampleProfiles = (read) => readdirSync(EXAMPLES).filter((file) => file.endsWith('.json')).sort().map((file) => ({ example: file.slice(0, -'.json'.length), profile: read(`${EXAMPLES}${file}`) }));
