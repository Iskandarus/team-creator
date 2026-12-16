// What the setup has done so far, kept beside the build's record so a second run does only what is missing.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CREATOR_FOLDER } from '../build/build.mjs';
import { gh } from '../build/git.mjs';
import { waitingOut } from './github/rate-limits.mjs';

export const SETUP_RESULT = `${CREATOR_FOLDER}/setup-result.json`;

/** A refusal or a failure of the setup, said in one line that names no secret, with `listed`, the paths that line names in short, printed one per line above it. */
export class SetupError extends Error {
  constructor(message, listed = []) {
    super(message);
    this.listed = listed;
  }
}

const NAMED = 3;

/** `paths` as a stop line names them: all of 3 or fewer, more as their count with the first 3. */
export const namedPaths = (paths) => (paths.length <= NAMED ? paths.join(', ') : `${paths.length} files (${paths.slice(0, NAMED).join(', ')} and ${paths.length - NAMED} more)`);

/** The lines that list `paths` above a stop line that names them: each of more than 3, none of 3 or fewer. */
export const listedAbove = (paths) => (paths.length <= NAMED ? [] : [...paths]);

/** The lines a stop prints: the paths it lists, then its own line. */
export const stopLines = (error) => [...error.listed, error.message];

/** The record of the setup in `common` with `save()` to write it back: `board`, `kit` and `issues`. */
export function setupState(common) {
  const file = join(common, SETUP_RESULT);
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  state.issues ??= [];
  const save = () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
  };
  return { state, save };
}

/** The lines of an error message, the kit's kept stderr among them, trimmed and joined with one space. */
export const detailLines = (message) => String(message).split('\n').map((line) => line.trim()).filter(Boolean).join(' ');

export const lastLine = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean).at(-1) ?? 'no reason given';

/** Runs gh, waiting out rate limits, and answers its output, or refuses naming the command and the last line gh gave. */
export function mustGh(args, root) {
  const result = waitingOut(args.slice(0, 2).join(' '), () => gh(args, root));
  if (!result.ok) throw new SetupError(`gh ${args.slice(0, 2).join(' ')} failed: ${lastLine(result.stderr || result.stdout)}`);
  return result.stdout;
}
