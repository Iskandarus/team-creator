// The shape of a git call that the fault hook traces and faults by: where it ran, its subcommand and options, with paths dropped.

import { dirname, resolve } from 'node:path';

const comparable = (folder) => {
  const path = resolve(folder).replace(/[\\/]+$/, '');
  return process.platform === 'win32' ? path.toLowerCase() : path;
};

/** The creator's clone that holds the script `script`, `<clone>/build/build.mjs`. */
export const cloneOf = (script) => resolve(dirname(script), '..');

/** `clone` when the call ran in the creator's clone, else `project`. */
export const placeOf = (cwd, clone) => (comparable(cwd ?? process.cwd()) === comparable(clone) ? 'clone' : 'project');

/** The arguments of a call with what follows `--`, the path of a `<rev>:<path>` and every absolute path dropped. */
export function shapeOf(args) {
  const end = args.indexOf('--');
  return (end === -1 ? args : args.slice(0, end)).filter((arg) => !/^([a-zA-Z]:)?[\\/]/.test(arg)).map((arg) => (arg.startsWith('-') ? arg : arg.replace(/:.*$/, ':')));
}

/** One distinct call: its place and its shape, as one line. */
export const callKey = (place, args) => [place, ...shapeOf(args)].join(' ');
