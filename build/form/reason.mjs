// The reason a form check that did not run gives: the line of its error, with every path of the machine cut to the path inside the project, the kit or the creator.

import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CREATOR = fileURLToPath(new URL('../../', import.meta.url));
const KIT = join(CREATOR, '.kit', 'kit');
const ERROR_LINES = [/^\w*Error\b/, /^[A-Z]\w+: /];

const PATH_CHARACTER = String.raw`[^\\/:*?"'\x60<>|\s(),]`;
const SEGMENT = `${PATH_CHARACTER}+`;
const REST = String.raw`(?:${SEGMENT}(?: +${SEGMENT})*[\\/])*(?:${SEGMENT})?`;
const PATH_END = String.raw`(?=\.*(?!${PATH_CHARACTER}))`;
const FILE_URL = String.raw`file:\/\/(?:[\w.-]+(?=\/))?(?:\/?[A-Za-z]:)?[^\s'"\x60<>():]*`;
const DRIVE = String.raw`(?<!\w)[A-Za-z]:[\\/]${REST}`;
const UNC = String.raw`(?:\\\\|(?<=^|[\s'"\x60(\[=,<])\/\/)${SEGMENT}[\\/]${REST}`;
const ROOTED = String.raw`(?<=^|[\s'"\x60(\[=,:<])\/(?:${SEGMENT}(?: +${SEGMENT})*\/)*${SEGMENT}`;
const SENTENCE_END = /(?<=[^\\/.])[.,]+$/;

const escaped = (part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/^([a-z]):$/, (drive, letter) => `[${letter}${letter.toUpperCase()}]:`);
const literalOf = (anchor) => String.raw`(?<!\w)${anchor.split('/').map(escaped).join(String.raw`[\\/]`)}${PATH_END}(?:[\\/]${REST})?`;
const machinePathsOf = (roots, homes) => new RegExp([FILE_URL, ...roots.flat().map(literalOf), ...homes.map(literalOf), DRIVE, UNC, ROOTED].join('|'), process.platform === 'win32' ? 'gi' : 'g');

/** The first line that reads as an error message, else the first line; undefined for none. */
export const errorLine = (lines) => lines.find((line) => ERROR_LINES.some((pattern) => pattern.test(line))) ?? lines[0];

const forward = (path) => path.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (drive, letter) => `${letter.toLowerCase()}:`).replace(/\/+$/, '');
const blind = (path) => (process.platform === 'win32' ? path.toLowerCase() : path);

function realOf(path) {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}

const shapesOf = (path) => [...new Set([path, realOf(path)].map(forward))];
const rootsOf = (root) => [root, KIT, CREATOR].map(shapesOf);

function nativeOf(candidate) {
  if (!candidate.startsWith('file:')) return candidate;
  try {
    return fileURLToPath(candidate);
  } catch {
    return candidate.replace(/^file:\/+/, '');
  }
}

function insideOf(path, roots) {
  for (const group of roots) {
    for (const anchor of group) {
      const head = blind(path.slice(0, anchor.length));
      if (head !== blind(anchor)) continue;
      if (path.length === anchor.length) return '.';
      if (path[anchor.length] === '/') return path.slice(anchor.length + 1);
    }
  }
  return null;
}

function cut(candidate, roots, homes) {
  const tail = SENTENCE_END.exec(candidate)?.[0] ?? '';
  const path = forward(nativeOf(candidate.slice(0, candidate.length - tail.length)));
  const isHome = homes.some((home) => blind(home) === blind(path));
  return (insideOf(path, roots) ?? (isHome ? '~' : path.split('/').pop())) + tail;
}

/** `text` with each path of the machine cut to its path inside the project at `root`, the kit or the creator, the `home` folder itself to ~, else to its file name. */
export const withoutMachinePaths = (text, root, home = homedir()) => {
  const roots = rootsOf(root);
  const homes = shapesOf(home);
  return text.replace(machinePathsOf(roots, homes), (candidate) => cut(candidate, roots, homes));
};
