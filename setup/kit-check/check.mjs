#!/usr/bin/env node
// Tells whether the autopilot kit at a source and a tag holds what a team the creator builds relies on, reading its files and never running them.
//   node setup/kit-check/check.mjs --from <source> --ref <tag>
// Prints one line of JSON: the tag's commit on a pass (exit 0), or the items the kit lacks or why it cannot be read (exit 1).

import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Refusal } from '../../.kit/kit/scripts/autopilot/kit/git.mjs';
import { MANIFEST_FILE } from '../../.kit/kit/scripts/autopilot/kit/manifest.mjs';
import { readTag } from '../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { CONTRACT } from './contract.mjs';
import { exportedNames, objectKeys, stringValues } from './scan.mjs';

export const USAGE = 'usage: node setup/kit-check/check.mjs --from <source> --ref <tag>';

const GIT_FAILED = /^git \S+ failed: /;
const UNFIT = ['manifest-missing', 'manifest-invalid', 'kit-path-unsafe', 'kit-file-not-regular'];
const OPTIONS = { '--from': 'source', '--ref': 'ref' };

const textOf = (entry) => String(entry.bytes).replace(/\r\n/g, '\n');

const HOLDS = {
  step: (text, { name }) => objectKeys(text, 'steps').has(name),
  export: (text, { name }) => exportedNames(text).has(name),
  command: (text, { name }) => stringValues(text).has(name),
  text: (text, { name }) => text.includes(name),
  line: (text, { pattern }) => pattern.test(text),
};

/** Whether `file`, an entry as `readTag` gives it, holds what `item` names inside it. */
export const holdsInside = (file, item) => HOLDS[item.kind](textOf(file), item);

/** Whether a kit as `readTag` gives it holds the seed, the folder or the file of `item`. */
export function present({ kit, seeds }, { kind, path }) {
  if (kind === 'seed') return seeds.has(path);
  if (kind === 'folder') return [...kit.keys()].some((key) => key.startsWith(path));
  return kit.has(path);
}

/** What the files of `kit`, a map of path to entry, lack of `item`: its path when there is no such file, the whole item when the file does not hold it, undefined when nothing is lacked. */
export function lackOf(kit, item) {
  if (!present({ kit }, item)) return item.path;
  return item.name === undefined || holdsInside(kit.get(item.path), item) ? undefined : item.item;
}

/** The items of the contract the kit read by `readTag` lacks, in the contract's order; nothing inside a missing file is named. */
export function missingItems(fetched) {
  const missing = [];
  const absent = new Set();
  for (const entry of CONTRACT.filter(({ kind }) => kind !== 'manifest')) {
    if (entry.kind in HOLDS) {
      if (absent.has(entry.path)) continue;
      const file = (entry.kind === 'line' ? fetched.seeds : fetched.kit).get(entry.path);
      if (!holdsInside(file, entry)) missing.push(entry.item);
    } else if (!present(fetched, entry)) {
      absent.add(entry.path);
      missing.push(entry.item);
    }
  }
  return missing;
}

/** What a kit lacks by `error`, a refusal of the pinned installer's rules on its manifest, or undefined for any other error. */
export function unfitLacks(error) {
  if (!(error instanceof Refusal) || !UNFIT.includes(error.code)) return undefined;
  return error.code === 'manifest-missing' ? [MANIFEST_FILE] : error.causes;
}

function readKit(source, ref) {
  const folder = mkdtempSync(join(tmpdir(), 'kit-check-'));
  try {
    return { fetched: readTag(source, ref, folder) };
  } catch (error) {
    if (unfitLacks(error) !== undefined) return { missing: unfitLacks(error) };
    if (error instanceof Refusal) return { reason: error.causes.join('; ') };
    if (GIT_FAILED.test(error.message)) return { reason: error.message };
    throw error;
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** The check on the kit at `source` and the tag `ref` as `{answer, seeds, kit}`, with the seeds and the kit files of the checked commit only on a pass. */
export function inspectKit(source, ref) {
  const read = readKit(source, ref);
  if (read.reason) return { answer: { ok: false, source, ref, reason: read.reason } };
  const missing = read.missing ?? missingItems(read.fetched);
  if (missing.length > 0) return { answer: { ok: false, source, ref, missing } };
  return { answer: { ok: true, source, ref, commit: read.fetched.commit }, seeds: read.fetched.seeds, kit: read.fetched.kit };
}

/** The answer of the check on the kit at `source` and the tag `ref`: a pass with its commit, the missing items, or the reason it cannot be read. */
export const checkKit = (source, ref) => inspectKit(source, ref).answer;

function parse(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 2) {
    const name = OPTIONS[argv[index]];
    if (!name || name in options || argv[index + 1] === undefined) return null;
    options[name] = argv[index + 1];
  }
  return options.source !== undefined && options.ref !== undefined ? options : null;
}

if (existsSync(process.argv[1] ?? '') && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const options = parse(process.argv.slice(2));
  if (!options) {
    process.stderr.write(`${USAGE}\n`);
    process.exitCode = 2;
  } else {
    const answer = checkKit(options.source, options.ref);
    process.stdout.write(`${JSON.stringify(answer)}\n`);
    process.exitCode = answer.ok ? 0 : 1;
  }
}
