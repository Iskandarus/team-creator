// The stack check of a team: no file the team adds on its branch, and no line it adds to a file it changes, holds a word of a stack its project does not use.

import { gitBytes, tryGit } from '../../build/git.mjs';

/** The entries of `git diff --name-status` from `base` to `branch`, renames as a delete and an add. */
export function changesOn(repo, branch, base = 'main') {
  const listed = tryGit(['diff', '--name-status', '--no-renames', '-z', base, branch, '--'], repo);
  if (!listed.ok) throw new Error(`git diff ${base} ${branch} failed: ${listed.stderr.split('\n')[0]}`);
  const parts = listed.raw.split('\0').filter(Boolean);
  const changes = [];
  for (let index = 0; index + 1 < parts.length; index += 2) changes.push({ status: parts[index][0], path: parts[index + 1] });
  return changes;
}

/** The text of `path` on `ref`, or null when it is absent or not text. */
export function textOn(repo, ref, path) {
  const bytes = gitBytes(['show', `${ref}:${path}`], repo);
  if (bytes === null || bytes.includes(0)) return null;
  return bytes.toString('utf8').replace(/\r\n/g, '\n');
}

/** The numbers of the lines `branch` adds to `path` over `base`. */
export function addedLines(repo, branch, path, base = 'main') {
  const shown = tryGit(['diff', '-U0', '--no-renames', '--no-color', base, branch, '--', path], repo);
  if (!shown.ok) throw new Error(`git diff ${base} ${branch} -- ${path} failed: ${shown.stderr.split('\n')[0]}`);
  const added = [];
  for (const [, start, count] of shown.raw.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    for (let line = Number(start); line < Number(start) + Number(count ?? 1); line += 1) added.push(line);
  }
  return added;
}

/** The files the team adds or changes on `branch`, with their text and, for a changed file, the lines it adds. */
export function teamFilesOn(repo, branch, base = 'main') {
  return changesOn(repo, branch, base)
    .filter(({ status }) => status === 'A' || status === 'M')
    .map(({ status, path }) => ({ path, text: textOn(repo, branch, path), ...(status === 'M' ? { added: addedLines(repo, branch, path, base) } : {}) }))
    .filter(({ text }) => text !== null);
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const wordPattern = (word) => new RegExp(`(?<![A-Za-z0-9])${escaped(word)}s?(?![A-Za-z0-9])`, 'gi');

/** Every stack word in `files` (only in the `added` lines of a file that has them), as `<path>:<line> <word as written>`, in the order of the files and their lines. */
export function stackFindings(files, words) {
  const patterns = [...new Set(words)].map(wordPattern);
  const found = [];
  for (const { path, text, added } of files) {
    const scanned = added ? new Set(added) : null;
    text.split('\n').forEach((line, index) => {
      if (scanned && !scanned.has(index + 1)) return;
      for (const pattern of patterns) for (const [word] of line.matchAll(pattern)) found.push(`${path}:${index + 1} ${word}`);
    });
  }
  return found;
}
