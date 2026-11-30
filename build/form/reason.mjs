// The reason a form check that did not run gives: the line of its error, with a quoted JSON snippet cut to "...", the home folder to ~, another user's home folder alone to ... and every other path of the machine cut to the path inside the project, the kit or the creator.

import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CREATOR = fileURLToPath(new URL('../../', import.meta.url));
const KIT = join(CREATOR, '.kit', 'kit');
const ERROR_LINES = [/^\w*Error\b/, /^[A-Z]\w+: /];
const FLAGS = process.platform === 'win32' ? 'gi' : 'g';

const PATH_CHARACTER = String.raw`[^\\/:*?"'\x60<>|\s(),]`;
const NAME_CHARACTER = String.raw`[^\\/:*?"'\x60<>|\s(),=;{}\[\]]`;
const SEPARATOR = String.raw`(?:\\+|\/)`;
const SEGMENT = `${PATH_CHARACTER}+`;
const REST = String.raw`(?:${SEGMENT}(?: +${SEGMENT})*${SEPARATOR})*(?:${SEGMENT})?`;
const PATH_END = String.raw`(?=\.*(?!${PATH_CHARACTER}))`;
const URL_PREFIX = String.raw`(?:file:\/\/(?:[\w.-]+(?=\/))?\/?)?`;
const FILE_URL = String.raw`file:\/\/(?:[\w.-]+(?=\/))?(?:\/?[A-Za-z]:)?[^\s'"\x60<>():]*`;
const DRIVE = String.raw`(?<!\w)[A-Za-z]:${SEPARATOR}${REST}`;
const EQUAL_RUNS_RELATIVE = String.raw`(?<=${NAME_CHARACTER})(?<run>\\+)${SEGMENT}\k<run>(?!\\)`;
const BEFORE_PATH = String.raw`\s'"\x60(\[\]{};=,<`;
const UNC = String.raw`(?:(?<!\\)(?!${EQUAL_RUNS_RELATIVE})\\{2,}|(?<=^|[${BEFORE_PATH}])\/\/)${SEGMENT}${SEPARATOR}${REST}`;
const ROOTED = String.raw`(?<=^|[${BEFORE_PATH}:])\/(?:${SEGMENT}(?: +${SEGMENT})*\/)*${SEGMENT}`;
const BACKSLASH_ROOTED = String.raw`(?<=^|[${BEFORE_PATH}:])\\+${SEGMENT}(?: +${SEGMENT})*${SEPARATOR}(?=${PATH_CHARACTER})${REST}`;
const TILDE = String.raw`~${SEPARATOR}${REST}`;
const QUOTED_HOME = String.raw`(?<=(?<quote>['"\x60]))(?:[A-Za-z]:)?${SEPARATOR}(?:home|[Uu][Ss][Ee][Rr][Ss])${SEPARATOR}${SEGMENT}(?: +${SEGMENT})+${SEPARATOR}?(?=\k<quote>)`;
const ONE_SEGMENT = String.raw`\/[^/]+?(?<after>[=;{}[\]]*)$`;
const LONE_HOMES = [new RegExp(String.raw`^\/(?:home|Users)${ONE_SEGMENT}`), new RegExp(String.raw`^\/?[a-z]:\/users${ONE_SEGMENT}`, 'i')];
const LONE_BACKSLASH_HOME = new RegExp(String.raw`^\/+users${ONE_SEGMENT}`, 'i');
const SENTENCE_END = /(?<=[^\\/.])[.,]+$/;
const JSON_SNIPPET = /(?<=^|[:,] )(?:\.{3})?".*"(?:\.{3})?(?= is not valid JSON)/;

const escaped = (part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/^([a-z]):$/, (drive, letter) => `[${letter}${letter.toUpperCase()}]:`);
const literalOf = (anchor) => String.raw`(?<!\w)${URL_PREFIX}${anchor.split('/').map(escaped).join(SEPARATOR)}${PATH_END}(?:${SEPARATOR}${REST})?`;
const machinePathsOf = (roots) => new RegExp([...roots.flat().map(literalOf), QUOTED_HOME, FILE_URL, DRIVE, UNC, ROOTED, BACKSLASH_ROOTED, TILDE].join('|'), FLAGS);

const byteOf = (byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`.replace(/[A-F]/g, (letter) => `[${letter}${letter.toLowerCase()}]`);
const characterOf = (character) => (/[\w.~-]/.test(character) ? escaped(character) : `(?:${escaped(character)}|${[...Buffer.from(character)].map(byteOf).join('')})`);
const spelledOf = (shape, separator) => shape.split('/').map((segment) => (/^[a-z]:$/i.test(segment) ? escaped(segment) : [...segment].map(characterOf).join(''))).join(separator);

/** The first line that reads as an error message, else the first line; undefined for none. */
export const errorLine = (lines) => lines.find((line) => ERROR_LINES.some((pattern) => pattern.test(line))) ?? lines[0];

const forward = (path) => path.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (drive, letter) => `${letter.toLowerCase()}:`).replace(/\/+$/, '');
const blind = (path) => (process.platform === 'win32' ? path.toLowerCase() : path);
const isFilesystemRoot = (shape) => /^(?:[a-z]:)?$/i.test(shape) || /^\/\/[^/]+(?:\/[^/]+)?$/.test(shape);

function realOf(path) {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}

const shapesOf = (path) => [...new Set([path, realOf(path)].map(forward))];
const rootsOf = (root) => [root, KIT, CREATOR].map(shapesOf);
const tailsOf = (home, roots) => roots.flat().filter((root) => blind(root) === blind(home) || blind(root).startsWith(`${blind(home)}/`)).map((root) => root.slice(home.length + 1));

/** The home folder as written and as its real path, in either separator form and percent-encoded or not, up to a name boundary and unless a root inside it follows; null for a home that is empty or a filesystem root. */
function homePatternOf(home, roots) {
  const shapes = shapesOf(home).filter((shape) => !isFilesystemRoot(shape)).sort((a, b) => b.length - a.length);
  if (shapes.length === 0) return null;
  const tails = [...new Set(shapes.flatMap((shape) => tailsOf(shape, roots)))].map((tail) => (tail === '' ? '' : `${spelledOf(tail, SEPARATOR)}${PATH_END}`));
  const unlessRoot = tails.length === 0 ? '' : String.raw`(?!${SEPARATOR}(?:${tails.join('|')}))`;
  return new RegExp(`(?:${shapes.map((shape) => spelledOf(shape, String.raw`[\\/]+`)).join('|')})${unlessRoot}(?![\\w-]|\\.\\w)`, FLAGS);
}

/** The path a `candidate` file URL names, read without its host so it is the same path on every platform; any other candidate as it is. */
function nativeOf(candidate) {
  if (!candidate.startsWith('file:')) return candidate;
  const hostless = candidate.replace(/^file:\/\/[\w.-]+(?=\/)/, 'file://');
  try {
    return fileURLToPath(hostless);
  } catch {
    return hostless.replace(/^file:\/\//, '');
  }
}

/** `...` and the delimiters after it for a forward `path` that is another user's home folder, a home-like parent with one segment under it; else null. */
function loneHomeOf(path, native) {
  const patterns = native.startsWith('\\') ? [...LONE_HOMES, LONE_BACKSLASH_HOME] : LONE_HOMES;
  const match = patterns.map((pattern) => pattern.exec(path)).find(Boolean);
  return match ? `...${match.groups.after}` : null;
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

function cut(candidate, roots) {
  const tail = SENTENCE_END.exec(candidate)?.[0] ?? '';
  const native = nativeOf(candidate.slice(0, candidate.length - tail.length));
  const path = forward(native).replace(/(?!^)\/{2,}/g, '/');
  return (insideOf(path, roots) ?? loneHomeOf(path, native) ?? path.split('/').pop()) + tail;
}

/** `text` with a quoted JSON snippet cut to "...", the `home` folder itself to ~, then each path of the machine to its path inside the project at `root`, the kit or the creator, else another user's home folder alone to ... and any other path to its file name. */
export const withoutMachinePaths = (text, root, home = homedir()) => {
  const roots = rootsOf(root);
  const homePattern = homePatternOf(home, roots);
  const unquoted = text.replace(JSON_SNIPPET, '"..."');
  const homeless = homePattern === null ? unquoted : unquoted.replace(homePattern, '~');
  return homeless.replace(machinePathsOf(roots), (candidate) => cut(candidate, roots));
};
