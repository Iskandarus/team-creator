// The first tasks of a kit that keeps its tasks in a file of its own: appended there on the kit's branch, one line each by the entry its profile names, in the owner's order.

import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const TITLE = /\{title\}/g;

/** The line of `entry` for the task `title`, each `{title}` replaced by the title as typed. */
export const entryLine = (entry, title) => entry.replace(TITLE, () => title);

/** Whether `path` is a regular file of the project at `root`, reached through no link. */
export function plainFileIn(root, path) {
  try {
    if (!lstatSync(join(root, path)).isFile()) return false;
    return relative(realpathSync(root), realpathSync(join(root, path))).split(sep).join('/') === path;
  } catch {
    return false;
  }
}

/** Appends to the file of `list` the line of each of its tasks the file does not hold yet, after ending its last line, with the file's own line end, its new bytes given to `wrote` first; answers how many it appended, or null when the file is no plain file of the project at `root`. */
export function appendTasks(root, { path, entry, tasks }, wrote = () => {}) {
  if (!plainFileIn(root, path)) return null;
  const bytes = readFileSync(join(root, path));
  const text = bytes.toString('utf8');
  const end = text.includes('\r\n') ? '\r\n' : '\n';
  const held = new Set(text.split(/\r?\n/));
  const added = [];
  for (const { title } of tasks) {
    const line = entryLine(entry, title);
    if (held.has(line)) continue;
    held.add(line);
    added.push(line);
  }
  if (added.length === 0) return 0;
  const ending = text === '' || text.endsWith('\n') ? '' : end;
  const listed = Buffer.concat([bytes, Buffer.from(`${ending}${added.map((line) => `${line}${end}`).join('')}`, 'utf8')]);
  wrote(listed);
  writeFileSync(join(root, path), listed);
  return added.length;
}

/** Files the first tasks of `list` in the kit's task file, its new bytes given to `wrote`, and hands the change to `commit` as its paths and message; answers what the record keeps of them, `{file, appended}`, or null when the file is not in the project. */
export function fileTasks(root, list, commit, wrote) {
  const appended = appendTasks(root, list, wrote);
  if (appended === null) return null;
  if (appended > 0) commit([list.path], tasksCommit(list.path));
  return { file: list.path, appended };
}

const tasksCommit = (path) => `File the first tasks in ${path}\n\nThe first tasks of the team, one line each in the owner's order, as\nthe kit's task list reads them. The lock keeps the hash of the file\nas the kit shipped it, so the file differs from it by these lines.`;

/** What the setup says of the first tasks `filed` on `branch`. */
export function filedLine({ file, appended }, branch) {
  if (appended === 0) return `The first tasks are in ${file} already: the setup appended none.`;
  return `Filed ${appended === 1 ? 'the first task' : `the ${appended} first tasks`} in ${file} on ${branch}, in the owner's order.`;
}
