#!/usr/bin/env node
// Lists the regular files of a kit at a tag or a commit its source holds, or prints the text of one, reading them as text and running nothing of the kit.
//   node setup/kit-check/browse.mjs --from <source> (--ref <tag> | --commit <40 hex>) [--file <path>]
// Prints one line of JSON: the files and the paths skipped, or the text of the file, on a success (exit 0); why it cannot be read (exit 1).

import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { holdingSource } from '../install/held.mjs';
import { readPinned } from './pin.mjs';

export const USAGE = 'usage: node setup/kit-check/browse.mjs --from <source> (--ref <tag> | --commit <40 hex>) [--file <path>]';

const COMMIT = /^[0-9a-f]{40}$/;
const FLAGS = new Set(['--from', '--ref', '--commit', '--file']);

/** The `{from, ref, commit, file}` the arguments name, or null when they do not fit the usage. */
export function parseArguments(argv) {
  const given = {};
  for (let at = 0; at < argv.length; at += 2) {
    const [flag, value] = [argv[at], argv[at + 1]];
    if (!FLAGS.has(flag) || value === undefined || flag in given) return null;
    given[flag] = value;
  }
  const { '--from': from, '--ref': ref, '--commit': commit, '--file': file } = given;
  if (from === undefined || (ref === undefined) === (commit === undefined)) return null;
  if (commit !== undefined && !COMMIT.test(commit)) return null;
  return { from, ref, commit, file };
}

function holdingReason(source, commit) {
  const folder = mkdtempSync(join(tmpdir(), 'kit-browse-'));
  try {
    const held = holdingSource(source, commit, folder);
    if (held.unreadable) return `the source ${source} does not exist or cannot be read`;
    if (held.unheld) return `the kit at ${commit} of ${source} is on no branch and no tag of its source`;
    return undefined;
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** The answer for `{from, ref, commit, file}`: the files of the kit, or the text of `file`, or why not. */
export function browse({ from: source, ref, commit, file }) {
  const pin = commit === undefined ? { tag: ref } : { commit };
  const refused = (reason) => ({ ok: false, source, pin, reason });
  if (commit !== undefined) {
    const reason = holdingReason(source, commit);
    if (reason !== undefined) return refused(reason);
  }
  const read = readPinned({ source, pin, install: { way: 'files' } }, file === undefined ? [] : [file]);
  if (read.reason !== undefined) return refused(read.reason);
  if (file === undefined) return { ok: true, source, pin, commit: read.commit, files: [...read.kit.keys()], skipped: read.skipped };
  const entry = read.kit.get(file);
  if (entry === undefined) return refused(`the kit at ${ref ?? commit} of ${source} holds no plain file ${file}`);
  return { ok: true, source, pin, commit: read.commit, path: file, text: String(entry.bytes) };
}

if (existsSync(process.argv[1] ?? '') && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const given = parseArguments(process.argv.slice(2));
  if (given === null) {
    process.stderr.write(`${USAGE}\n`);
    process.exitCode = 2;
  } else {
    const answer = browse(given);
    process.stdout.write(`${JSON.stringify(answer)}\n`);
    process.exitCode = answer.ok ? 0 : 1;
  }
}
