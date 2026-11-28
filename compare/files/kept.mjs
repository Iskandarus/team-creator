// The kept check of a team: its branch only adds files, the project's own files stay byte for byte, and `.gitignore` gains at most the lines that let git see the team and the one that ignores the autopilot's state.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gitBytes } from '../../build/git.mjs';
import { ADDED_LINES } from '../../build/gitignore.mjs';
import { changesOn, textOn } from './stack.mjs';

const SAID = { M: 'is modified', D: 'is deleted', T: 'changes its type' };

const linesOf = (text) => (text ?? '').split('\n').filter((line) => line.trim() !== '');

function gitignoreChanges(beforeText, afterText) {
  const before = linesOf(beforeText);
  const after = linesOf(afterText);
  const lost = before.filter((line) => !after.includes(line));
  const gained = after.filter((line) => !before.includes(line) && !ADDED_LINES.includes(line));
  return [...lost.map((line) => `.gitignore loses ${line}`), ...gained.map((line) => `.gitignore gains ${line}`)];
}

const gitignoreFindings = (repo, base, branch) => gitignoreChanges(textOn(repo, base, '.gitignore'), textOn(repo, branch, '.gitignore'));

/** What the branch does to the project's files other than add the team: each a path and what happened to it. */
export function keptFindings(repo, { branch, base = 'main', kept = [] }) {
  const found = [];
  for (const path of kept) if (gitBytes(['cat-file', '-e', `${base}:${path}`], repo) === null) found.push(`${path}, a kept file, is not on ${base}`);
  for (const { status, path } of changesOn(repo, branch, base)) {
    if (status === 'A') continue;
    if (path === '.gitignore' && status === 'M') found.push(...gitignoreFindings(repo, base, branch));
    else found.push(`${path} ${SAID[status] ?? `has the status ${status}`}`);
  }
  return found;
}

/** Every file under `folder`, as paths of the project. */
export function filesUnder(folder) {
  return readdirSync(folder).flatMap((name) => (statSync(join(folder, name)).isDirectory() ? filesUnder(join(folder, name)).map((path) => `${name}/${path}`) : [name]));
}

/** The base files of `folder` that `branch` does not hold byte for byte; `.gitignore` may gain only the lines the build adds to it. */
export function baseFindings(repo, branch, folder) {
  return filesUnder(folder).sort().flatMap((path) => {
    const bytes = gitBytes(['show', `${branch}:${path}`], repo);
    if (path === '.gitignore' && bytes !== null) return gitignoreChanges(readFileSync(join(folder, path), 'utf8'), bytes.toString('utf8'));
    return bytes !== null && bytes.equals(readFileSync(join(folder, path))) ? [] : [`${path} differs from the recorded base file`];
  });
}
